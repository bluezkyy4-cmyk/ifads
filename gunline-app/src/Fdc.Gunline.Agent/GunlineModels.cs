using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Fdc.Gunline.Agent;

public enum GunlineConnectionState
{
    Offline,
    Connecting,
    Online,
    Reconnecting,
}

public sealed record GunlineSettings(string MasterIp, string Username, string Password);

public sealed class AuthResponse
{
    public string Token { get; set; } = "";
    public AuthUser User { get; set; } = new();
}

public sealed class AuthUser
{
    public string Id { get; set; } = "";
    public string Username { get; set; } = "";
    public string Role { get; set; } = "";
    public string? DisplayName { get; set; }
}

public sealed class GunlineMeResponse
{
    public GunlineMapping Mapping { get; set; } = new();
}

public sealed class GunlineCommandsResponse
{
    public GunlineMapping Mapping { get; set; } = new();
    public List<GunlineCommand> Commands { get; set; } = [];
}

public sealed class GunlineMapping
{
    public string Id { get; set; } = "";
    public string UserId { get; set; } = "";
    public string ScenarioId { get; set; } = "";
    public string FiringUnitId { get; set; } = "";
    public int GunNumber { get; set; }
    public bool Active { get; set; }
    public GunlineUser User { get; set; } = new();
    public GunlineScenario Scenario { get; set; } = new();
    public GunlineFiringUnit FiringUnit { get; set; } = new();
}

public sealed class GunlineUser
{
    public string Id { get; set; } = "";
    public string Username { get; set; } = "";
    public string Role { get; set; } = "";
    public string? DisplayName { get; set; }
}

public sealed class GunlineScenario
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
}

public sealed class GunlineFiringUnit
{
    public string Id { get; set; } = "";
    public string? CallSign { get; set; }
    public string? UnitName { get; set; }
    public string? ShortName { get; set; }
    public int? GunCount { get; set; }
    public string? ActiveFiringPointId { get; set; }
    public List<GunlineFiringPoint> FiringPoints { get; set; } = [];
}

public sealed class GunlineFiringPoint
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public double? Easting { get; set; }
    public double? Northing { get; set; }
    public double? Altitude { get; set; }
    public bool Active { get; set; }
}

public sealed class GunlineCommand
{
    public string Id { get; set; } = "";
    public string ScenarioId { get; set; } = "";
    public string MissionId { get; set; } = "";
    public string FiringUnitId { get; set; } = "";
    public string? FiringPointId { get; set; }
    public int GunNumber { get; set; }
    public string? TargetNumber { get; set; }
    public string Status { get; set; } = "NOT_READY";
    public GunlineCommandData CommandData { get; set; } = new();
    public double? Df { get; set; }
    public double? Qe { get; set; }
    public DateTimeOffset? ReceivedAt { get; set; }
    public DateTimeOffset? ReadyAt { get; set; }
    public DateTimeOffset? CreatedAt { get; set; }
    public DateTimeOffset? UpdatedAt { get; set; }

    [JsonIgnore]
    public bool IsReady => string.Equals(Status, "READY", StringComparison.OrdinalIgnoreCase);

    [JsonIgnore]
    public bool IsFired => string.Equals(Status, "FIRED", StringComparison.OrdinalIgnoreCase);
}

public sealed class GunlineCommandData
{
    [JsonConverter(typeof(FlexibleStringJsonConverter))]
    public string? CffNumber { get; set; }
    public string? TargetNumber { get; set; }
    public string? FiringUnitCallSign { get; set; }
    public string? FiringPointId { get; set; }
    public string? FiringPointName { get; set; }
    public int? GunNumber { get; set; }
    public string? UnitToFire { get; set; }
    public double? Df { get; set; }
    public double? Qe { get; set; }
    public string? WarningOrder { get; set; }
    public bool? IsAdjustFire { get; set; }
    public string? AdjustingElement { get; set; }
    public int? AdjustingGunNumber { get; set; }
    public bool? FireAllowedForGun { get; set; }
    public string? FireBlockedReason { get; set; }
    public string? MethodBadge { get; set; }
    public string? MethodFullLabel { get; set; }
    public string? Charge { get; set; }
    public string? Projectile { get; set; }
    public string? Fuze { get; set; }
    public string? Method { get; set; }
    public GunlineWorksheetDetails WorksheetDetails { get; set; } = new();
    public List<GunlineRecordRow> RecordRows { get; set; } = [];
    public DateTimeOffset? IssuedAt { get; set; }
    public string? Source { get; set; }
}

public sealed class GunlineWorksheetDetails
{
    public string? UnitToFireLabel { get; set; }
    public string? RoundsToFireLabel { get; set; }
    public string? Projectile { get; set; }
    public string? Lot { get; set; }
    public string? Charge { get; set; }
    public string? Fuze { get; set; }
    public string? FuzeSetting { get; set; }
    public string? TimeOfFlight { get; set; }
    public string? AdjustEffect { get; set; }
}

public sealed class GunlineRecordRow
{
    public int ShotNumber { get; set; }
    public string? FireType { get; set; }
    public string? ChtDf { get; set; }
    public string? Range { get; set; }
    public string? Df { get; set; }
    public string? Qe { get; set; }
    public string? Count { get; set; }
    public string? AmmoType { get; set; }
    public Dictionary<string, int>? Cells { get; set; }
}

public sealed class FlexibleStringJsonConverter : JsonConverter<string?>
{
    public override string? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        return reader.TokenType switch
        {
            JsonTokenType.Null => null,
            JsonTokenType.String => reader.GetString(),
            JsonTokenType.Number => ReadNumberAsString(ref reader),
            _ => throw new JsonException($"Cannot convert {reader.TokenType} to string."),
        };
    }

    public override void Write(Utf8JsonWriter writer, string? value, JsonSerializerOptions options)
    {
        if (value is null)
        {
            writer.WriteNullValue();
            return;
        }
        writer.WriteStringValue(value);
    }

    private static string ReadNumberAsString(ref Utf8JsonReader reader)
    {
        if (reader.TryGetInt64(out var longValue))
        {
            return longValue.ToString(CultureInfo.InvariantCulture);
        }
        if (reader.TryGetDecimal(out var decimalValue))
        {
            return decimalValue.ToString(CultureInfo.InvariantCulture);
        }
        return reader.GetDouble().ToString(CultureInfo.InvariantCulture);
    }
}

public sealed record AgentSnapshot(
    GunlineConnectionState State,
    string Message,
    GunlineMapping? Mapping,
    IReadOnlyList<GunlineCommand> Commands,
    DateTimeOffset LastUpdated)
{
    public GunlineCommand? ActiveCommand => Commands.FirstOrDefault();
}
