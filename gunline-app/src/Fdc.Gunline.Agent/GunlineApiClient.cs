using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Fdc.Gunline.Agent;

public sealed class GunlineApiClient : IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true,
    };

    private readonly HttpClient _http;
    private string _token = "";

    public GunlineApiClient(string masterIp)
    {
        _http = new HttpClient
        {
            BaseAddress = BuildBaseUri(masterIp),
            Timeout = Timeout.InfiniteTimeSpan,
        };
    }

    public Uri BaseAddress => _http.BaseAddress!;

    public async Task<AuthResponse> LoginAsync(string username, string password, CancellationToken cancellationToken)
    {
        var response = await PostAsync<AuthResponse>("auth/login", new { username, password }, cancellationToken);
        _token = response.Token;
        return response;
    }

    public Task<GunlineMeResponse> GetMeAsync(CancellationToken cancellationToken)
        => GetAsync<GunlineMeResponse>("gunline/me", cancellationToken);

    public Task<GunlineCommandsResponse> GetCommandsAsync(CancellationToken cancellationToken)
        => GetAsync<GunlineCommandsResponse>("gunline/commands", cancellationToken);

    public Task<GunlineCommand> MarkReceivedAsync(string commandId, CancellationToken cancellationToken)
        => PostAsync<GunlineCommand>($"gunline/commands/{Uri.EscapeDataString(commandId)}/received", new { }, cancellationToken);

    public Task<GunlineCommand> MarkReadyAsync(string commandId, CancellationToken cancellationToken)
        => PostAsync<GunlineCommand>($"gunline/commands/{Uri.EscapeDataString(commandId)}/ready", new { }, cancellationToken);

    public Task<GunlineCommand> MarkHoldAsync(string commandId, CancellationToken cancellationToken)
        => PostAsync<GunlineCommand>($"gunline/commands/{Uri.EscapeDataString(commandId)}/hold", new { }, cancellationToken);

    public Task<GunlineCommand> MarkFireAsync(string commandId, CancellationToken cancellationToken)
        => PostAsync<GunlineCommand>($"gunline/commands/{Uri.EscapeDataString(commandId)}/fire", new { }, cancellationToken);

    public async Task StreamEventsAsync(Func<GunlineCommand, Task> onCommand, CancellationToken cancellationToken)
    {
        using var request = CreateRequest(HttpMethod.Get, "gunline/events");
        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var error = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new InvalidOperationException($"SSE connection failed ({(int)response.StatusCode}): {error}");
        }

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var reader = new StreamReader(stream, Encoding.UTF8);
        var eventName = "message";
        var data = new StringBuilder();

        while (!cancellationToken.IsCancellationRequested)
        {
            var line = await reader.ReadLineAsync(cancellationToken);
            if (line is null) break;
            if (line.Length == 0)
            {
                if (eventName == "command" && data.Length > 0)
                {
                    var command = JsonSerializer.Deserialize<GunlineCommand>(data.ToString(), JsonOptions);
                    if (command is not null) await onCommand(command);
                }
                eventName = "message";
                data.Clear();
                continue;
            }
            if (line.StartsWith("event:", StringComparison.OrdinalIgnoreCase))
            {
                eventName = line["event:".Length..].Trim();
            }
            else if (line.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
            {
                if (data.Length > 0) data.AppendLine();
                data.Append(line["data:".Length..].TrimStart());
            }
        }
    }

    private async Task<T> GetAsync<T>(string relativeUrl, CancellationToken cancellationToken)
    {
        using var timeout = CreateApiTimeout(cancellationToken);
        using var request = CreateRequest(HttpMethod.Get, relativeUrl);
        using var response = await _http.SendAsync(request, timeout.Token);
        return await ReadJsonAsync<T>(response, timeout.Token);
    }

    private async Task<T> PostAsync<T>(string relativeUrl, object payload, CancellationToken cancellationToken)
    {
        using var timeout = CreateApiTimeout(cancellationToken);
        using var request = CreateRequest(HttpMethod.Post, relativeUrl);
        request.Content = JsonContent.Create(payload, options: JsonOptions);
        using var response = await _http.SendAsync(request, timeout.Token);
        return await ReadJsonAsync<T>(response, timeout.Token);
    }

    private HttpRequestMessage CreateRequest(HttpMethod method, string relativeUrl)
    {
        var request = new HttpRequestMessage(method, relativeUrl);
        if (!string.IsNullOrWhiteSpace(_token))
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        }
        return request;
    }

    private static async Task<T> ReadJsonAsync<T>(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(string.IsNullOrWhiteSpace(body)
                ? $"API failed: {(int)response.StatusCode}"
                : body);
        }
        var result = JsonSerializer.Deserialize<T>(body, JsonOptions);
        return result ?? throw new InvalidOperationException("API returned empty response.");
    }

    private static Uri BuildBaseUri(string masterIp)
    {
        var text = (masterIp ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrWhiteSpace(text)) throw new ArgumentException("Master IP is required.", nameof(masterIp));
        if (!text.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            && !text.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            text = "http://" + text;
        }

        var builder = new UriBuilder(text);
        if (builder.Uri.IsDefaultPort)
        {
            builder.Port = 3001;
        }

        var path = builder.Path.Trim('/');
        builder.Path = string.IsNullOrWhiteSpace(path)
            ? "api/"
            : path.EndsWith("api", StringComparison.OrdinalIgnoreCase)
                ? path + "/"
                : path + "/api/";
        return builder.Uri;
    }

    private static CancellationTokenSource CreateApiTimeout(CancellationToken cancellationToken)
    {
        var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(15));
        return timeout;
    }

    public void Dispose() => _http.Dispose();
}
