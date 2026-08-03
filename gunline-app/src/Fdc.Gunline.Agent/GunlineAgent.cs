namespace Fdc.Gunline.Agent;

public sealed class GunlineAgent : IAsyncDisposable
{
    private readonly LocalLog _log;
    private readonly HashSet<string> _receivedCommandIds = [];
    private GunlineApiClient? _client;
    private CancellationTokenSource? _loopCts;
    private AgentSnapshot _snapshot = new(
        GunlineConnectionState.Offline,
        "Offline",
        null,
        [],
        DateTimeOffset.Now);

    public GunlineAgent(LocalLog? log = null)
    {
        _log = log ?? new LocalLog();
        _log.LineWritten += (_, line) => LogLineWritten?.Invoke(this, line);
    }

    public event EventHandler<AgentSnapshot>? SnapshotChanged;
    public event EventHandler<string>? LogLineWritten;

    public AgentSnapshot Snapshot => _snapshot;
    public LocalLog Log => _log;

    public async Task StartAsync(GunlineSettings settings, CancellationToken cancellationToken = default)
    {
        await StopAsync();
        _client?.Dispose();
        _client = new GunlineApiClient(settings.MasterIp);
        _receivedCommandIds.Clear();
        SetSnapshot(GunlineConnectionState.Connecting, $"Connecting to {_client.BaseAddress}");
        _log.Write("LOGIN", $"Connecting master={_client.BaseAddress} user={settings.Username}");

        var auth = await _client.LoginAsync(settings.Username, settings.Password, cancellationToken);
        if (!string.Equals(auth.User.Role, "GUN", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("บัญชีนี้ไม่ใช่ role GUN");
        }

        var me = await _client.GetMeAsync(cancellationToken);
        var commands = await _client.GetCommandsAsync(cancellationToken);
        ApplyCommands(me.Mapping, commands.Commands, GunlineConnectionState.Online, "Online");
        _log.Write("LOGIN", $"Login success gun={me.Mapping.GunNumber} unit={me.Mapping.FiringUnit?.CallSign ?? me.Mapping.FiringUnit?.UnitName}");
        LogActiveCommand("SYNC", commands.Commands.FirstOrDefault());

        _loopCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        _ = RunEventLoopAsync(_loopCts.Token);
        _ = RunPollingLoopAsync(_loopCts.Token);
        _ = MarkActiveReceivedAsync(_loopCts.Token);
    }

    public async Task StopAsync()
    {
        var cts = _loopCts;
        _loopCts = null;
        if (cts is not null)
        {
            cts.Cancel();
            cts.Dispose();
        }
        await Task.CompletedTask;
    }

    public async Task MarkReadyAsync(GunlineCommand command, CancellationToken cancellationToken = default)
    {
        if (_client is null) throw new InvalidOperationException("Not connected.");
        var updated = await _client.MarkReadyAsync(command.Id, cancellationToken);
        UpsertCommand(updated, "Ready sent");
        _log.Write("READY", $"command={updated.Id} gun={updated.GunNumber} df={updated.Df ?? updated.CommandData.Df} qe={updated.Qe ?? updated.CommandData.Qe}");
    }

    public async Task MarkHoldAsync(GunlineCommand command, CancellationToken cancellationToken = default)
    {
        if (_client is null) throw new InvalidOperationException("Not connected.");
        var updated = await _client.MarkHoldAsync(command.Id, cancellationToken);
        UpsertCommand(updated, "Hold sent");
        _log.Write("HOLD", $"command={updated.Id} gun={updated.GunNumber}");
    }

    public async Task MarkFireAsync(GunlineCommand command, CancellationToken cancellationToken = default)
    {
        if (_client is null) throw new InvalidOperationException("Not connected.");
        var updated = await _client.MarkFireAsync(command.Id, cancellationToken);
        UpsertCommand(updated, "Fire sent");
        _log.Write("FIRE", $"command={updated.Id} gun={updated.GunNumber} df={updated.Df ?? updated.CommandData.Df} qe={updated.Qe ?? updated.CommandData.Qe}");
    }

    private async Task RunEventLoopAsync(CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested && _client is not null)
        {
            try
            {
                await _client.StreamEventsAsync(async command =>
                {
                    UpsertCommand(command, "Command received");
                    _log.Write("RECEIVED", $"SSE command={command.Id} gun={command.GunNumber}");
                    LogActiveCommand("ACTIVE", command);
                    await MarkActiveReceivedAsync(cancellationToken);
                }, cancellationToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception ex)
            {
                SetSnapshot(GunlineConnectionState.Reconnecting, "SSE reconnecting");
                _log.Write("OFFLINE", $"SSE disconnected: {ex.Message}");
                try
                {
                    await Task.Delay(TimeSpan.FromSeconds(5), cancellationToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
            }
        }
    }

    private async Task RunPollingLoopAsync(CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested && _client is not null)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(5), cancellationToken);
                var commands = await _client.GetCommandsAsync(cancellationToken);
                ApplyCommands(commands.Mapping, commands.Commands, GunlineConnectionState.Online, "Online");
                LogActiveCommand("SYNC", commands.Commands.FirstOrDefault());
                await MarkActiveReceivedAsync(cancellationToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception ex)
            {
                SetSnapshot(GunlineConnectionState.Reconnecting, "Offline / Reconnecting");
                _log.Write("OFFLINE", $"Polling failed: {ex.Message}");
            }
        }
    }

    private async Task MarkActiveReceivedAsync(CancellationToken cancellationToken)
    {
        var active = _snapshot.ActiveCommand;
        if (_client is null || active is null || active.IsReady || !_receivedCommandIds.Add(active.Id)) return;
        try
        {
            var updated = await _client.MarkReceivedAsync(active.Id, cancellationToken);
            UpsertCommand(updated, "Command acknowledged");
            _log.Write("RECEIVED", $"command={updated.Id} gun={updated.GunNumber}");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _log.Write("RECEIVED_FAIL", ex.Message);
        }
    }

    private void ApplyCommands(
        GunlineMapping? mapping,
        IEnumerable<GunlineCommand> commands,
        GunlineConnectionState state,
        string message)
    {
        var ordered = commands
            .OrderByDescending(command => command.CreatedAt ?? DateTimeOffset.MinValue)
            .ToList();
        _snapshot = new AgentSnapshot(state, message, mapping, ordered, DateTimeOffset.Now);
        SnapshotChanged?.Invoke(this, _snapshot);
    }

    private void UpsertCommand(GunlineCommand command, string message)
    {
        var nextCommands = _snapshot.Commands
            .Where(item => item.Id != command.Id)
            .Append(command)
            .OrderByDescending(item => item.CreatedAt ?? DateTimeOffset.MinValue)
            .ToList();
        _snapshot = _snapshot with
        {
            State = GunlineConnectionState.Online,
            Message = message,
            Commands = nextCommands,
            LastUpdated = DateTimeOffset.Now,
        };
        SnapshotChanged?.Invoke(this, _snapshot);
    }

    private void SetSnapshot(GunlineConnectionState state, string message)
    {
        _snapshot = _snapshot with
        {
            State = state,
            Message = message,
            LastUpdated = DateTimeOffset.Now,
        };
        SnapshotChanged?.Invoke(this, _snapshot);
    }

    private void LogActiveCommand(string eventName, GunlineCommand? command)
    {
        if (command is null) return;
        var df = command.Df ?? command.CommandData.Df;
        var qe = command.Qe ?? command.CommandData.Qe;
        _log.Write(eventName, $"active command={command.Id} target={command.TargetNumber ?? command.CommandData.TargetNumber ?? "-"} df={df?.ToString() ?? "-"} qe={qe?.ToString() ?? "-"}");
    }

    public async ValueTask DisposeAsync()
    {
        await StopAsync();
        _client?.Dispose();
    }
}
