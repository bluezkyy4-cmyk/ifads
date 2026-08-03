namespace Fdc.Gunline.Agent;

public sealed class LocalLog
{
    private readonly string _path;

    public LocalLog(string? baseDirectory = null)
    {
        var root = baseDirectory ?? AppContext.BaseDirectory;
        var logDirectory = System.IO.Path.Combine(root, "logs");
        Directory.CreateDirectory(logDirectory);
        _path = System.IO.Path.Combine(logDirectory, "gunline.log");
    }

    public string Path => _path;

    public event EventHandler<string>? LineWritten;

    public void Write(string eventName, string message)
    {
        var line = $"{DateTimeOffset.Now:yyyy-MM-dd HH:mm:ss zzz} [{eventName}] {message}";
        File.AppendAllText(_path, line + Environment.NewLine);
        LineWritten?.Invoke(this, line);
    }
}
