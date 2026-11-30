using System.Collections.ObjectModel;
using System.Globalization;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using Fdc.Gunline.Agent;

namespace Fdc.Gunline.App;

public partial class MainWindow : Window
{
    private readonly GunlineAgent _agent = new();
    private readonly ObservableCollection<CommandItem> _commandItems = [];
    private readonly ObservableCollection<FiringPointItem> _firingPointItems = [];
    private readonly ObservableCollection<RecordRowItem> _recordItems = [];
    private AgentSnapshot _snapshot = new(GunlineConnectionState.Offline, "Offline", null, [], DateTimeOffset.Now);
    private GunlineCommand? _displayedCommand;
    private RecordRowItem? _selectedRecord;
    private string? _selectedRecordCommandId;
    private string? _selectedFiringPointId;
    private string _firingPointListSignature = "";
    private bool _firingPointManuallySelected;
    private bool _updatingFiringPointList;
    private bool _updatingRecordList;
    private string _lastTouchActionKey = "";
    private DateTime _lastTouchActionAt = DateTime.MinValue;

    public MainWindow()
    {
        InitializeComponent();
        CommandList.ItemsSource = _commandItems;
        FiringPointList.ItemsSource = _firingPointItems;
        RecordList.ItemsSource = _recordItems;
        ResetHeader();
        _agent.SnapshotChanged += Agent_SnapshotChanged;
        _agent.LogLineWritten += (_, line) => Dispatcher.Invoke(() => AppendLog(line));
        Loaded += MainWindow_Loaded;
    }

    private async void ConnectButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch(nameof(ConnectButton))) return;
        await ConnectAsync();
    }

    private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        var devSettings = ReadDevSettings();
        if (devSettings is null)
        {
            MasterIpBox.Focus();
            return;
        }

        MasterIpBox.Text = devSettings.MasterIp;
        UsernameBox.Text = devSettings.Username;
        PasswordBox.Password = devSettings.Password;
        LoginMessage.Text = "DEV AUTO LOGIN";
        AppendLog("DEV AUTO LOGIN enabled from process environment.");
        await ConnectAsync();
    }

    private async Task ConnectAsync()
    {
        LoginMessage.Text = "";
        ConnectButton.IsEnabled = false;
        try
        {
            var settings = new GunlineSettings(
                MasterIpBox.Text.Trim(),
                UsernameBox.Text.Trim(),
                PasswordBox.Password);

            if (string.IsNullOrWhiteSpace(settings.MasterIp)
                || string.IsNullOrWhiteSpace(settings.Username)
                || string.IsNullOrWhiteSpace(settings.Password))
            {
                LoginMessage.Text = "กรอก Master IP, ID และ Password ให้ครบ";
                return;
            }

            await _agent.StartAsync(settings);
            LoginPanel.Visibility = Visibility.Collapsed;
            CommandPanel.Visibility = Visibility.Visible;
        }
        catch (Exception ex)
        {
            LoginMessage.Text = ex.Message;
            AppendLog($"LOGIN FAILED {ex.Message}");
        }
        finally
        {
            ConnectButton.IsEnabled = true;
        }
    }

    private async void LogoutButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch(nameof(LogoutButton))) return;
        await LogoutAsync();
    }

    private async Task LogoutAsync()
    {
        await _agent.StopAsync();
        LoginPanel.Visibility = Visibility.Visible;
        CommandPanel.Visibility = Visibility.Collapsed;
        ConnectionText.Text = "Offline";
        CloseModal();
        ResetHeader();
    }

    private async void ReadyButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch(nameof(ReadyButton))) return;
        await ToggleReadyHoldAsync();
    }

    private async Task ToggleReadyHoldAsync()
    {
        if (_displayedCommand is null) return;
        if (_displayedCommand.IsFired) return;

        var isHold = _displayedCommand.IsReady;
        ReadyButton.IsEnabled = false;
        FireButton.IsEnabled = false;
        try
        {
            if (isHold)
            {
                await _agent.MarkHoldAsync(_displayedCommand);
            }
            else
            {
                await _agent.MarkReadyAsync(_displayedCommand);
            }
        }
        catch (Exception ex)
        {
            var action = isHold ? "HOLD" : "READY";
            AppendLog($"{action} FAILED {ex.Message}");
            MessageBox.Show(ex.Message, $"{action} failed", MessageBoxButton.OK, MessageBoxImage.Warning);
        }
        finally
        {
            UpdateActionButtons(_displayedCommand);
        }
    }

    private async void FireButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch(nameof(FireButton))) return;
        await FireCurrentCommandAsync();
    }

    private async Task FireCurrentCommandAsync()
    {
        if (_displayedCommand is null || !_displayedCommand.IsReady || !CanFireCommand(_displayedCommand)) return;

        ReadyButton.IsEnabled = false;
        FireButton.IsEnabled = false;
        try
        {
            await _agent.MarkFireAsync(_displayedCommand);
        }
        catch (Exception ex)
        {
            AppendLog($"FIRE FAILED {ex.Message}");
            MessageBox.Show(ex.Message, "FIRE failed", MessageBoxButton.OK, MessageBoxImage.Warning);
        }
        finally
        {
            UpdateActionButtons(_displayedCommand);
        }
    }

    private void CommandList_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        var selected = CommandList.SelectedItem as CommandItem;
        if (selected is not null)
        {
            ShowCommand(selected.Command);
            return;
        }

        if (_commandItems.Count == 0)
        {
            ShowCommand(null, noTarget: true);
        }
    }

    private void FiringPointList_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_updatingFiringPointList) return;
        if (FiringPointList.SelectedItem is not FiringPointItem selected) return;

        _selectedFiringPointId = selected.Id;
        _firingPointManuallySelected = true;
        UpdateSelectedFiringPointText(selected);
        UpdateHeaderTitle(_snapshot.Mapping);
        RefreshTargetList();
        CloseModal();
    }

    private void FiringPointButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch(nameof(FiringPointButton))) return;
        ShowModal(FiringPointModal);
    }

    private void LogButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch(nameof(LogButton))) return;
        ShowModal(LogModal);
        LogBox.ScrollToEnd();
    }

    private void RecordButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch(nameof(RecordButton))) return;
        ShowRecordModal();
    }

    private void CloseModalButton_Click(object sender, RoutedEventArgs e)
    {
        if (IgnoreMouseClickAfterTouch("CloseModal")) return;
        CloseModal();
    }

    private async void TouchButton_PreviewTouchUp(object sender, TouchEventArgs e)
    {
        if (sender is not Button button || !button.IsEnabled) return;

        var actionKey = GetButtonActionKey(button);
        if (!AllowTouchAction(actionKey))
        {
            e.Handled = true;
            return;
        }

        e.Handled = true;
        await RunButtonActionAsync(button, actionKey);
    }

    private void CommandList_PreviewTouchDown(object sender, TouchEventArgs e)
    {
        if (FindAncestor<ListBoxItem>(e.OriginalSource as DependencyObject) is not { } item) return;
        if (item.DataContext is not CommandItem selected) return;

        var actionKey = $"Command:{selected.Command.Id}";
        if (!AllowTouchAction(actionKey))
        {
            e.Handled = true;
            return;
        }

        CommandList.SelectedItem = selected;
        ShowCommand(selected.Command);
        e.Handled = true;
    }

    private void FiringPointList_PreviewTouchDown(object sender, TouchEventArgs e)
    {
        if (FindAncestor<ListBoxItem>(e.OriginalSource as DependencyObject) is not { } item) return;
        if (item.DataContext is not FiringPointItem selected) return;

        var actionKey = $"FP:{selected.Id}";
        if (!AllowTouchAction(actionKey))
        {
            e.Handled = true;
            return;
        }

        var wasAlreadySelected = ReferenceEquals(FiringPointList.SelectedItem, selected);
        FiringPointList.SelectedItem = selected;
        if (wasAlreadySelected)
        {
            CloseModal();
        }
        e.Handled = true;
    }

    private void RecordList_PreviewTouchDown(object sender, TouchEventArgs e)
    {
        if (FindAncestor<ListBoxItem>(e.OriginalSource as DependencyObject) is not { } item) return;
        if (item.DataContext is not RecordRowItem selected) return;

        var actionKey = $"Record:{selected.ShotNumber}";
        if (!AllowTouchAction(actionKey))
        {
            e.Handled = true;
            return;
        }

        SelectRecordRow(selected);
        e.Handled = true;
    }

    private void RecordList_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_updatingRecordList) return;
        if (RecordList.SelectedItem is RecordRowItem selected)
        {
            SelectRecordRow(selected);
        }
    }

    private void Agent_SnapshotChanged(object? sender, AgentSnapshot snapshot)
    {
        Dispatcher.Invoke(() =>
        {
            _snapshot = snapshot;
            ApplySnapshot(snapshot);
        });
    }

    private void ApplySnapshot(AgentSnapshot snapshot)
    {
        ConnectionText.Text = $"{snapshot.State}  {snapshot.LastUpdated:HH:mm:ss}";
        ConnectionText.Foreground = snapshot.State == GunlineConnectionState.Online
            ? Brushes.LightGreen
            : snapshot.State == GunlineConnectionState.Reconnecting
                ? (Brush)FindResource("NeonYellowBrush")
                : Brushes.Gray;

        UpdateHeader(snapshot);

        RefreshTargetList();
    }

    private void UpdateHeader(AgentSnapshot snapshot)
    {
        var mapping = snapshot.Mapping;
        if (mapping is null)
        {
            ResetHeader();
            return;
        }

        var firingPoints = mapping.FiringUnit?.FiringPoints ?? [];
        _updatingFiringPointList = true;
        try
        {
            var firingPointListSignature = BuildFiringPointSignature(firingPoints);
            if (!string.Equals(_firingPointListSignature, firingPointListSignature, StringComparison.Ordinal))
            {
                _firingPointItems.Clear();
                foreach (var point in firingPoints)
                {
                    _firingPointItems.Add(new FiringPointItem(point));
                }
                _firingPointListSignature = firingPointListSignature;
            }

            if (_firingPointItems.Count == 0)
            {
                FiringPointButton.IsEnabled = false;
                FiringPointList.SelectedItem = null;
                SelectedFiringPointText.Text = "FP -";
                _selectedFiringPointId = null;
                _firingPointManuallySelected = false;
                UpdateHeaderTitle(mapping);
                return;
            }

            FiringPointButton.IsEnabled = true;
            if (_firingPointManuallySelected
                && _firingPointItems.All(point => !SameId(point.Id, _selectedFiringPointId)))
            {
                _selectedFiringPointId = null;
                _firingPointManuallySelected = false;
            }

            var preferredFiringPointId = _firingPointManuallySelected
                ? _selectedFiringPointId
                : FirstNonEmpty(
                    snapshot.ActiveCommand?.FiringPointId,
                    snapshot.ActiveCommand?.CommandData?.FiringPointId,
                    mapping.FiringUnit?.ActiveFiringPointId);
            var selectedPoint = _firingPointItems.FirstOrDefault(point => SameId(point.Id, preferredFiringPointId))
                ?? _firingPointItems.FirstOrDefault(point => point.IsActive)
                ?? _firingPointItems[0];

            FiringPointList.SelectedItem = selectedPoint;
            _selectedFiringPointId = selectedPoint.Id;
            UpdateSelectedFiringPointText(selectedPoint);
            UpdateHeaderTitle(mapping);
        }
        finally
        {
            _updatingFiringPointList = false;
        }
    }

    private void UpdateHeaderTitle(GunlineMapping? mapping)
    {
        if (mapping is null)
        {
            SetHeaderPlainText("Gunline");
            return;
        }

        var unitName = TextOrDash(FirstNonEmpty(
            mapping.FiringUnit?.UnitName,
            mapping.Scenario?.Name,
            mapping.FiringUnit?.CallSign));
        var selectedFiringPoint = GetSelectedFiringPoint();
        SetHeaderContext(
            $"Gun#{mapping.GunNumber} {unitName}",
            selectedFiringPoint?.Name ?? "FP -",
            selectedFiringPoint?.GridText ?? "---- ----",
            selectedFiringPoint?.AltText ?? "ALT -");
    }

    private void ResetHeader()
    {
        SetHeaderPlainText("Gunline");
        FiringPointButton.IsEnabled = false;
        _updatingFiringPointList = true;
        try
        {
            FiringPointList.SelectedItem = null;
            _firingPointItems.Clear();
            _firingPointListSignature = "";
        }
        finally
        {
            _updatingFiringPointList = false;
        }
        SelectedFiringPointText.Text = "FP -";
        _selectedFiringPointId = null;
        _firingPointManuallySelected = false;
    }

    private void SetHeaderPlainText(string text)
    {
        HeaderTitleText.Inlines.Clear();
        HeaderTitleText.Inlines.Add(new Run(text)
        {
            Foreground = (Brush)FindResource("NeonYellowBrush")
        });
    }

    private void SetHeaderContext(string gunUnit, string firingPointName, string gridText, string altText)
    {
        HeaderTitleText.Inlines.Clear();
        HeaderTitleText.Inlines.Add(new Run(gunUnit)
        {
            Foreground = (Brush)FindResource("NeonYellowBrush")
        });
        HeaderTitleText.Inlines.Add(new Run(" | ")
        {
            Foreground = (Brush)FindResource("MutedBrush")
        });
        HeaderTitleText.Inlines.Add(new Run(firingPointName)
        {
            Foreground = (Brush)FindResource("CyanBrush")
        });
        HeaderTitleText.Inlines.Add(new Run($" {gridText} ")
        {
            Foreground = Brushes.LightYellow
        });
        HeaderTitleText.Inlines.Add(new Run(altText)
        {
            Foreground = (Brush)FindResource("LimeBrush")
        });
    }

    private void SetCommandHeader(string targetNumber, string? methodFullLabel)
    {
        CommandHeaderText.Inlines.Clear();
        CommandHeaderText.Inlines.Add(new Run(targetNumber)
        {
            Foreground = (Brush)FindResource("NeonYellowBrush")
        });

        if (string.IsNullOrWhiteSpace(methodFullLabel) || methodFullLabel == "-")
        {
            return;
        }

        CommandHeaderText.Inlines.Add(new Run(" : ")
        {
            Foreground = (Brush)FindResource("MutedBrush")
        });
        CommandHeaderText.Inlines.Add(new Run(methodFullLabel)
        {
            Foreground = (Brush)FindResource("CyanBrush")
        });
    }

    private void UpdateSelectedFiringPointText(FiringPointItem point)
    {
        SelectedFiringPointText.Text = $"{point.Name}  {point.GridText}  {point.AltText}";
    }

    private void RefreshTargetList()
    {
        var previousCommandId = (CommandList.SelectedItem as CommandItem)?.Command.Id ?? _displayedCommand?.Id;

        _commandItems.Clear();
        foreach (var command in _snapshot.Commands.Where(CommandMatchesSelectedFiringPoint))
        {
            _commandItems.Add(new CommandItem(command));
        }

        if (_commandItems.Count == 0)
        {
            CommandList.SelectedItem = null;
            ShowCommand(null, noTarget: true);
            return;
        }

        var selectedItem = _commandItems.FirstOrDefault(item => item.Command.Id == previousCommandId)
            ?? _commandItems[0];
        CommandList.SelectedItem = selectedItem;
        ShowCommand(selectedItem.Command);
    }

    private bool CommandMatchesSelectedFiringPoint(GunlineCommand command)
    {
        if (string.IsNullOrWhiteSpace(_selectedFiringPointId))
        {
            return true;
        }

        return SameId(command.FiringPointId, _selectedFiringPointId)
            || SameId(command.CommandData?.FiringPointId, _selectedFiringPointId);
    }

    private FiringPointItem? GetSelectedFiringPoint()
        => _firingPointItems.FirstOrDefault(point => SameId(point.Id, _selectedFiringPointId));

    private void ShowModal(UIElement modal)
    {
        FiringPointModal.Visibility = Visibility.Collapsed;
        LogModal.Visibility = Visibility.Collapsed;
        RecordModal.Visibility = Visibility.Collapsed;
        modal.Visibility = Visibility.Visible;
        ModalOverlay.Visibility = Visibility.Visible;
    }

    private void CloseModal()
    {
        FiringPointModal.Visibility = Visibility.Collapsed;
        LogModal.Visibility = Visibility.Collapsed;
        RecordModal.Visibility = Visibility.Collapsed;
        ModalOverlay.Visibility = Visibility.Collapsed;
    }

    private async Task RunButtonActionAsync(Button button, string actionKey)
    {
        switch (actionKey)
        {
            case nameof(ConnectButton):
                await ConnectAsync();
                break;
            case nameof(LogoutButton):
                await LogoutAsync();
                break;
            case nameof(ReadyButton):
                await ToggleReadyHoldAsync();
                break;
            case nameof(FireButton):
                await FireCurrentCommandAsync();
                break;
            case nameof(FiringPointButton):
                ShowModal(FiringPointModal);
                break;
            case nameof(LogButton):
                ShowModal(LogModal);
                LogBox.ScrollToEnd();
                break;
            case nameof(RecordButton):
                ShowRecordModal();
                break;
            default:
                if (string.Equals(button.Content?.ToString(), "ปิด", StringComparison.Ordinal))
                {
                    CloseModal();
                }
                break;
        }
    }

    private bool AllowTouchAction(string actionKey)
    {
        var now = DateTime.UtcNow;
        if (string.Equals(_lastTouchActionKey, actionKey, StringComparison.Ordinal)
            && (now - _lastTouchActionAt).TotalMilliseconds < 450)
        {
            return false;
        }

        _lastTouchActionKey = actionKey;
        _lastTouchActionAt = now;
        return true;
    }

    private bool IgnoreMouseClickAfterTouch(string actionKey)
    {
        return string.Equals(_lastTouchActionKey, actionKey, StringComparison.Ordinal)
            && (DateTime.UtcNow - _lastTouchActionAt).TotalMilliseconds < 900;
    }

    private static string GetButtonActionKey(Button button)
    {
        if (!string.IsNullOrWhiteSpace(button.Name)) return button.Name;
        if (string.Equals(button.Content?.ToString(), "ปิด", StringComparison.Ordinal)) return "CloseModal";
        return button.Content?.ToString() ?? "Button";
    }

    private static T? FindAncestor<T>(DependencyObject? current) where T : DependencyObject
    {
        while (current is not null)
        {
            if (current is T match) return match;
            current = VisualTreeHelper.GetParent(current);
        }
        return null;
    }

    private void ShowCommand(GunlineCommand? command, bool noTarget = false)
    {
        var commandChanged = !SameId(_displayedCommand?.Id, command?.Id);
        _displayedCommand = command;
        if (commandChanged)
        {
            ResetSelectedRecord();
        }
        if (command is null)
        {
            SetCommandHeader(noTarget ? "NO TARGET" : "-", null);
            DfText.Text = "----";
            QeText.Text = "----";
            RecordButton.Visibility = Visibility.Collapsed;
            ResetCommandDetailLayout();
            SetCommandDetailValues("-", "-", "-", "-", "-", "-", "ว.", "-", "ว.แล่น", "-");
            ReadyButton.IsEnabled = false;
            FireButton.IsEnabled = false;
            ReadyButton.Content = "READY";
            FireButton.Content = "FIRE";
            ReadyButton.Style = (Style)FindResource("ReadyButtonStyle");
            FireButton.Style = (Style)FindResource("FireButtonStyle");
            return;
        }

        var data = command.CommandData;
        RefreshRecordItems(command);
        UpdateRecordButton(command);
        var details = data.WorksheetDetails ?? new GunlineWorksheetDetails();
        ResetCommandDetailLayout();
        SetCommandHeader(TextOrDash(command.TargetNumber ?? data.TargetNumber), DisplayMethodFullLabel(data));
        DfText.Text = FormatMil(command.Df ?? data.Df);
        QeText.Text = FormatMil(command.Qe ?? data.Qe);
        UnitToFireText.Text = TextOrDash(details.UnitToFireLabel ?? DisplayUnitToFireLabel(data));
        RoundsToFireText.Text = TextOrDash(details.RoundsToFireLabel ?? FormatRoundCountLabel(data.Method));
        ProjectileText.Text = TextOrDash(details.Projectile ?? data.Projectile);
        LotText.Text = TextOrDash(details.Lot);
        ChargeText.Text = TextOrDash(details.Charge ?? data.Charge);
        FuzeText.Text = TextOrDash(details.Fuze ?? data.Fuze);
        TimeOfFlightText.Text = TextOrDash(details.TimeOfFlight);
        var adjustEffect = TextOrDash(details.AdjustEffect);
        var fuzeSetting = TextOrDash(details.FuzeSetting);
        if (fuzeSetting == "-" && adjustEffect != "-")
        {
            FuzeSettingLabelText.Text = "ใน ยผ.";
            FuzeSettingText.Text = adjustEffect;
        }
        else
        {
            FuzeSettingLabelText.Text = "ว.";
            FuzeSettingText.Text = fuzeSetting;
        }
        if (_selectedRecord is not null && SameId(_selectedRecordCommandId, command.Id))
        {
            SetCommandHeader(TextOrDash(command.TargetNumber ?? data.TargetNumber), $"{DisplayMethodFullLabel(data)} นัดที่ {_selectedRecord.ShotNumber}");
            ShowRecordDetails(_selectedRecord);
        }
        UpdateActionButtons(command);
    }

    private void ResetCommandDetailLayout()
    {
        UnitToFireDetailPanel.Visibility = Visibility.Visible;
        RoundsToFireDetailPanel.Visibility = Visibility.Visible;
        ProjectileDetailPanel.Visibility = Visibility.Visible;
        LotDetailPanel.Visibility = Visibility.Visible;
        ChargeDetailPanel.Visibility = Visibility.Visible;
        FuzeDetailPanel.Visibility = Visibility.Visible;
        FuzeSettingDetailPanel.Visibility = Visibility.Visible;
        TimeOfFlightDetailPanel.Visibility = Visibility.Visible;
        UnitToFireLabelText.Text = "หน่วยยิง";
        RoundsToFireLabelText.Text = "จำนวน";
        ProjectileLabelText.Text = "กส.";
        LotLabelText.Text = "งวดงาน";
        ChargeLabelText.Text = "บจ.";
        FuzeLabelText.Text = "ชนวน";
        FuzeSettingLabelText.Text = "ว.";
        TimeOfFlightLabelText.Text = "ว.แล่น";
    }

    private void SetCommandDetailValues(
        string unitToFire,
        string roundsToFire,
        string projectile,
        string lot,
        string charge,
        string fuze,
        string fuzeSettingLabel,
        string fuzeSetting,
        string timeOfFlightLabel,
        string timeOfFlight,
        string unitLabel = "หน่วยยิง",
        string roundsLabel = "จำนวน",
        string projectileLabel = "กส.",
        string lotLabel = "งวดงาน",
        string chargeLabel = "บจ.",
        string fuzeLabel = "ชนวน")
    {
        UnitToFireLabelText.Text = unitLabel;
        RoundsToFireLabelText.Text = roundsLabel;
        ProjectileLabelText.Text = projectileLabel;
        LotLabelText.Text = lotLabel;
        ChargeLabelText.Text = chargeLabel;
        FuzeLabelText.Text = fuzeLabel;
        FuzeSettingLabelText.Text = fuzeSettingLabel;
        TimeOfFlightLabelText.Text = timeOfFlightLabel;
        UnitToFireText.Text = unitToFire;
        RoundsToFireText.Text = roundsToFire;
        ProjectileText.Text = projectile;
        LotText.Text = lot;
        ChargeText.Text = charge;
        FuzeText.Text = fuze;
        FuzeSettingText.Text = fuzeSetting;
        TimeOfFlightText.Text = timeOfFlight;
    }

    private void ShowRecordDetails(RecordRowItem record)
    {
        ResetCommandDetailLayout();
        FuzeSettingDetailPanel.Visibility = Visibility.Collapsed;
        TimeOfFlightDetailPanel.Visibility = Visibility.Collapsed;
        SetCommandDetailValues(
            TextOrDash(record.AmmoTypeLabel),
            TextOrDash(record.CountLabel),
            TextOrDash(record.ChtDfLabel),
            TextOrDash(record.RangeLabel),
            TextOrDash(record.DfLabel),
            TextOrDash(record.QeLabel),
            "",
            "",
            "",
            "",
            "ชนิด",
            "จำนวน",
            "CHT DF",
            "RG",
            "DF",
            "QE");
    }

    private void RefreshRecordItems(GunlineCommand command)
    {
        var selectedShotNumber = SameId(_selectedRecordCommandId, command.Id) ? _selectedRecord?.ShotNumber : null;
        _updatingRecordList = true;
        try
        {
            _recordItems.Clear();
            foreach (var row in command.CommandData.RecordRows.OrderBy(row => row.ShotNumber))
            {
                _recordItems.Add(new RecordRowItem(row));
            }

            _selectedRecord = selectedShotNumber is null
                ? null
                : _recordItems.FirstOrDefault(item => item.ShotNumber == selectedShotNumber);
            RecordList.SelectedItem = _selectedRecord;
            if (_selectedRecord is null)
            {
                _selectedRecordCommandId = null;
            }
        }
        finally
        {
            _updatingRecordList = false;
        }
    }

    private void UpdateRecordButton(GunlineCommand command)
    {
        var isAdjustFire = IsAdjustFireCommand(command);
        RecordButton.Visibility = isAdjustFire ? Visibility.Visible : Visibility.Collapsed;
        RecordButton.IsEnabled = isAdjustFire;
    }

    private void ShowRecordModal()
    {
        if (_displayedCommand is null || !IsAdjustFireCommand(_displayedCommand)) return;
        RefreshRecordItems(_displayedCommand);
        ShowModal(RecordModal);
    }

    private void SelectRecordRow(RecordRowItem selected)
    {
        if (_displayedCommand is null) return;
        _selectedRecord = selected;
        _selectedRecordCommandId = _displayedCommand.Id;
        _updatingRecordList = true;
        try
        {
            RecordList.SelectedItem = selected;
        }
        finally
        {
            _updatingRecordList = false;
        }
        SetCommandHeader(
            TextOrDash(_displayedCommand.TargetNumber ?? _displayedCommand.CommandData.TargetNumber),
            $"{DisplayMethodFullLabel(_displayedCommand.CommandData)} นัดที่ {selected.ShotNumber}");
        ShowRecordDetails(selected);
        CloseModal();
    }

    private void ResetSelectedRecord()
    {
        _selectedRecord = null;
        _selectedRecordCommandId = null;
        _updatingRecordList = true;
        try
        {
            RecordList.SelectedItem = null;
        }
        finally
        {
            _updatingRecordList = false;
        }
    }

    private void UpdateActionButtons(GunlineCommand? command)
    {
        if (command is null)
        {
            ReadyButton.Content = "READY";
            FireButton.Content = "FIRE";
            ReadyButton.IsEnabled = false;
            FireButton.IsEnabled = false;
            ReadyButton.Style = (Style)FindResource("ReadyButtonStyle");
            FireButton.Style = (Style)FindResource("FireButtonStyle");
            return;
        }

        if (command.IsFired)
        {
            ReadyButton.Content = "HOLD";
            FireButton.Content = "FIRED";
            ReadyButton.IsEnabled = false;
            FireButton.IsEnabled = false;
            ReadyButton.Style = (Style)FindResource("HoldButtonStyle");
            FireButton.Style = (Style)FindResource("FireButtonStyle");
            return;
        }

        if (command.IsReady)
        {
            ReadyButton.Content = "HOLD";
            FireButton.Content = "FIRE";
            ReadyButton.IsEnabled = true;
            FireButton.IsEnabled = CanFireCommand(command);
            ReadyButton.Style = (Style)FindResource("HoldButtonStyle");
            FireButton.Style = (Style)FindResource("FireButtonStyle");
            return;
        }

        ReadyButton.Content = "READY";
        FireButton.Content = "FIRE";
        ReadyButton.IsEnabled = true;
        FireButton.IsEnabled = false;
        ReadyButton.Style = (Style)FindResource("ReadyButtonStyle");
        FireButton.Style = (Style)FindResource("FireButtonStyle");
    }

    private static bool CanFireCommand(GunlineCommand command)
    {
        if (IsAdjustFireCommand(command)) return command.CommandData.FireAllowedForGun == true;
        return command.CommandData.FireAllowedForGun != false;
    }

    private static bool IsAdjustFireCommand(GunlineCommand command)
    {
        if (command.CommandData.IsAdjustFire == true) return true;
        var warningOrder = StringOrEmpty(command.CommandData.WarningOrder).ToUpperInvariant();
        return warningOrder == "ADJUST FIRE" || warningOrder.Contains("ADJUST");
    }

    private void AppendLog(string line)
    {
        LogBox.AppendText(line + Environment.NewLine);
        if (LogBox.Text.Length > 20000)
        {
            LogBox.Text = LogBox.Text[^16000..];
        }
        LogBox.ScrollToEnd();
    }

    private void Window_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape && ModalOverlay.Visibility == Visibility.Visible)
        {
            CloseModal();
            e.Handled = true;
            return;
        }

        if (e.Key == Key.F11)
        {
            WindowState = WindowState == System.Windows.WindowState.Maximized
                ? System.Windows.WindowState.Normal
                : System.Windows.WindowState.Maximized;
            e.Handled = true;
        }
    }

    private static string TextOrDash(string? value)
        => string.IsNullOrWhiteSpace(value) ? "-" : value;

    private static string? FirstNonEmpty(params string?[] values)
        => values.FirstOrDefault(value => !string.IsNullOrWhiteSpace(value))?.Trim();

    private static string FormatMil(double? value)
        => value.HasValue ? Math.Round(value.Value).ToString("0000") : "----";

    private static string FormatGrid4(double? value)
    {
        if (!value.HasValue) return "----";
        var rounded = (int)Math.Round(value.Value);
        var grid = Math.Abs(rounded) % 10000;
        return grid.ToString("0000", CultureInfo.InvariantCulture);
    }

    private static string FormatAlt(double? value)
        => value.HasValue ? Math.Round(value.Value).ToString("0", CultureInfo.InvariantCulture) : "-";

    private static bool SameId(string? left, string? right)
        => !string.IsNullOrWhiteSpace(left)
            && !string.IsNullOrWhiteSpace(right)
            && string.Equals(left, right, StringComparison.OrdinalIgnoreCase);

    private static string BuildFiringPointSignature(IEnumerable<GunlineFiringPoint> points)
    {
        return string.Join("|", points.Select(point => string.Join(":",
            point.Id,
            point.Name,
            point.Easting?.ToString(CultureInfo.InvariantCulture) ?? "",
            point.Northing?.ToString(CultureInfo.InvariantCulture) ?? "",
            point.Altitude?.ToString(CultureInfo.InvariantCulture) ?? "",
            point.Active ? "1" : "0")));
    }

    private static string DisplayMethodBadge(GunlineCommandData data)
    {
        if (!string.IsNullOrWhiteSpace(data.MethodBadge)) return data.MethodBadge;
        var warningOrder = StringOrEmpty(data.WarningOrder).ToUpperInvariant();
        if (warningOrder.Contains("ADJUST")) return "ปย.";
        if (warningOrder.Contains("FIRE FOR EFFECT")) return "ยผ.";
        if (warningOrder == "SUPPRESSION") return "ยข.";
        if (warningOrder == "IMMEDIATE SUPPRESSION") return "ยฉ.";
        if (warningOrder == "IMMEDIATE SMOKE") return "คฉ.";
        if (warningOrder == "FINAL PROTECTIVE FIRES") return "FPF";
        return "-";
    }

    private static string DisplayMethodFullLabel(GunlineCommandData data)
    {
        if (!string.IsNullOrWhiteSpace(data.MethodFullLabel)) return data.MethodFullLabel;
        var warningOrder = StringOrEmpty(data.WarningOrder).ToUpperInvariant();
        if (warningOrder.Contains("ADJUST")) return "ปรับการยิง";
        if (warningOrder.Contains("FIRE FOR EFFECT")) return "ยิงหาผล";
        if (warningOrder == "SUPPRESSION") return "ยิงข่ม";
        if (warningOrder == "IMMEDIATE SUPPRESSION") return "ยิงข่มฉับพลัน";
        if (warningOrder == "IMMEDIATE SMOKE") return "ควันฉับพลัน";
        if (warningOrder == "FINAL PROTECTIVE FIRES") return "แนวยิงป้องกันขั้นสุดท้าย";
        return "-";
    }

    private string DisplayUnitToFireLabel(GunlineCommandData data)
    {
        var unit = StringOrEmpty(data.UnitToFire).ToUpperInvariant().Replace(" ", "_");
        if (string.IsNullOrWhiteSpace(unit) || unit is "BTRY" or "BATTERY")
        {
            return FormatFiringUnitShortName(_snapshot.Mapping?.FiringUnit) ?? data.UnitToFire ?? "-";
        }
        if (unit is "PLATOON" or "1ST_PLT" or "1ST_PLATOON" or "1_PLT" or "PLT_1") return "มว.1";
        if (unit is "2ND_PLT" or "2ND_PLATOON" or "2_PLT" or "PLT_2") return "มว.2";
        if (unit is "LEFT") return "ซ้าย";
        if (unit is "RIGHT") return "ขวา";
        if (unit is "CENTER" or "CENTRE") return "กลาง";
        if (unit.StartsWith("GUN_", StringComparison.Ordinal)) return $"#{unit[4..]}";
        return data.UnitToFire ?? "-";
    }

    private static string? FormatFiringUnitShortName(GunlineFiringUnit? firingUnit)
    {
        var raw = FirstNonEmpty(firingUnit?.UnitName, firingUnit?.ShortName, firingUnit?.CallSign);
        return raw?
            .Replace("ร้อย.ป.", "ร้อย.", StringComparison.Ordinal)
            .Replace("ร้อยป.", "ร้อย.", StringComparison.Ordinal)
            .Replace("ร้อย ป.", "ร้อย.", StringComparison.Ordinal);
    }

    private static string? FormatRoundCountLabel(string? value)
    {
        var match = Regex.Match(value ?? "", @"\d+");
        if (!match.Success) return null;
        var count = int.Parse(match.Value, CultureInfo.InvariantCulture);
        if (count < 1) return null;
        if (count <= 20) return char.ConvertFromUtf32(0x245f + count);
        if (count <= 35) return char.ConvertFromUtf32(0x3250 + (count - 20));
        if (count <= 50) return char.ConvertFromUtf32(0x32b0 + (count - 35));
        return count.ToString(CultureInfo.InvariantCulture);
    }

    private static string StringOrEmpty(string? value)
        => value?.Trim() ?? "";

    private static GunlineSettings? ReadDevSettings()
    {
        var masterIp = Environment.GetEnvironmentVariable("FDC_GUNLINE_DEV_MASTER_IP")?.Trim();
        var username = Environment.GetEnvironmentVariable("FDC_GUNLINE_DEV_USERNAME")?.Trim();
        var password = Environment.GetEnvironmentVariable("FDC_GUNLINE_DEV_PASSWORD") ?? "";
        return string.IsNullOrWhiteSpace(masterIp)
            || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password)
                ? null
                : new GunlineSettings(masterIp, username, password);
    }

    private sealed class CommandItem
    {
        public CommandItem(GunlineCommand command)
        {
            Command = command;
        }

        public GunlineCommand Command { get; }
        public string TargetLabel => Command.TargetNumber ?? Command.CommandData.TargetNumber ?? "-";
        public string DfLabel => FormatMil(Command.Df ?? Command.CommandData.Df);
        public string QeLabel => FormatMil(Command.Qe ?? Command.CommandData.Qe);

        public override string ToString()
        {
            return $"{TargetLabel} | DF {DfLabel} | QE {QeLabel}";
        }
    }

    private sealed class RecordRowItem
    {
        public RecordRowItem(GunlineRecordRow row)
        {
            Row = row;
        }

        public GunlineRecordRow Row { get; }
        public int ShotNumber => Row.ShotNumber;
        public string ShotLabel => $"นัด {ShotNumber}";
        public string CountLabel => TextOrDash(Row.Count);
        public string AmmoTypeLabel => TextOrDash(Row.AmmoType);
        public string ChtDfLabel => TextOrDash(Row.ChtDf);
        public string RangeLabel => TextOrDash(Row.Range);
        public string DfLabel => TextOrDash(Row.Df);
        public string QeLabel => TextOrDash(Row.Qe);
    }

    private sealed class FiringPointItem
    {
        public FiringPointItem(GunlineFiringPoint point)
        {
            Id = point.Id;
            Name = TextOrDash(point.Name);
            Easting = point.Easting;
            Northing = point.Northing;
            Altitude = point.Altitude;
            IsActive = point.Active;
        }

        public string Id { get; }
        public string Name { get; }
        public double? Easting { get; }
        public double? Northing { get; }
        public double? Altitude { get; }
        public bool IsActive { get; }
        public string DisplayName => Name;
        public string GridText => $"{FormatGrid4(Easting)} {FormatGrid4(Northing)}";
        public string AltText => $"ALT {FormatAlt(Altitude)}";
    }
}
