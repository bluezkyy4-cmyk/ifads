@echo off
echo FDC Gunline NORMAL RUN MODE
echo This launcher does not auto rebuild. For development, close this and run Gunline.Dev.bat.
echo.
pushd "\\192.168.31.98\gunline-app"
dotnet run --project .\src\Fdc.Gunline.App\Fdc.Gunline.App.csproj
popd
pause
