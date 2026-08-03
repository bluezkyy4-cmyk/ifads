# FDC Gunline App

Phase 2A prototype for a Windows gun-line receiver.

- Target runtime: Windows 10/11 with .NET 10 Desktop Runtime.
- Target display: 1920 x 1200, 150% scale, touchscreen.
- Network: LAN fixed IP. The operator enters the Master IP of the FDC backend.
- Scope: receive issued Fire Order commands, display DF/QE, acknowledge received, and confirm READY.
- Out of scope for Phase 2A: camera, image processing, sensors, motor control, and direct database access.

Build on a Windows machine with .NET 10 SDK:

```powershell
dotnet build .\Fdc.Gunline.sln
```

Run:

```powershell
dotnet run --project .\src\Fdc.Gunline.App\Fdc.Gunline.App.csproj
```

Normal launcher for a gun machine:

```bat
Gunline.bat
```

Dev watch launcher for prototype work from a Mac SMB share:

```bat
Gunline.Dev.bat
```

`Gunline.Dev.bat` asks for Master IP, Gunline ID, and password one time, then restarts the app automatically when `.xaml`, `.cs`, or `.csproj` files change. Keep the PowerShell watch window open while editing on the Mac. The credentials are passed only through process environment variables for that dev session.

The dev watcher uses content-hash polling for SMB shares, runs `dotnet build --no-incremental`, and launches the built app exe directly. Use `Gunline.bat` only for normal run mode; it does not auto rebuild.
