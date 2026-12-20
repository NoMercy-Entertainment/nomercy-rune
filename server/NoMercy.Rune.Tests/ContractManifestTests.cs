// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Linq;
using Newtonsoft.Json.Serialization;
using NoMercy.Rune.Engine;

namespace NoMercy.Rune.Tests;

[JsonConverter(typeof(StringEnumConverter), typeof(CamelCaseNamingStrategy))]
public enum ProbeKind
{
    FirstOne,
    Second,
}

public enum ProbeLevel
{
    Low,
    High,
}

public sealed class ManifestProbe : Component<ManifestProbe>
{
    public override string Type => "ManifestProbe";

    [JsonProperty("start_at_s")]
    public double? StartAtS { get; set; }

    public string? Plain { get; set; }

    [JsonIgnore]
    public string? Hidden { get; set; }

    public ProbeKind? Kind { get; set; }

    public ProbeLevel? Level { get; set; }
}

public sealed class ContractManifestTests
{
    private static JObject Manifest() =>
        JObject.Parse(ContractManifest.Write(typeof(ManifestProbe).Assembly));

    private static JObject WrittenProbe() =>
        JObject.Parse(
            RuneJson.Write(
                new ManifestProbe
                {
                    StartAtS = 3.5,
                    Plain = "plain",
                    Hidden = "hidden",
                    Kind = ProbeKind.FirstOne,
                    Level = ProbeLevel.High,
                }
            )
        );

    [Fact]
    public void Fields_OfAComponent_AreTheNamesRuneJsonWrites()
    {
        JObject fields = (JObject)Manifest()["components"]!["ManifestProbe"]!["fields"]!;
        JObject written = WrittenProbe();

        Assert.All(written.Properties(), property =>
            Assert.True(fields.ContainsKey(property.Name), property.Name)
        );
        Assert.True(written.ContainsKey("start_at_s"));
        Assert.False(fields.ContainsKey("startAtS"));
    }

    [Fact]
    public void Fields_OfAComponent_LeaveOutWhatRuneJsonLeavesOut()
    {
        JObject fields = (JObject)Manifest()["components"]!["ManifestProbe"]!["fields"]!;

        Assert.False(fields.ContainsKey("hidden"));
        Assert.False(WrittenProbe().ContainsKey("hidden"));
    }

    [Theory]
    [InlineData(ProbeKind.FirstOne)]
    [InlineData(ProbeKind.Second)]
    public void EnumValues_OfAShape_AreWhatRuneJsonWrites(ProbeKind kind)
    {
        JToken shape = Manifest()["shapes"]!["ProbeKind"]!;

        Assert.Contains(
            JToken.Parse(RuneJson.Write(kind)),
            shape["values"]!,
            JToken.EqualityComparer
        );
    }

    [Fact]
    public void EnumValues_WithoutAConverter_AreTheNumbersRuneJsonWrites()
    {
        JToken shape = Manifest()["shapes"]!["ProbeLevel"]!;

        Assert.Equal(
            [
                JToken.Parse(RuneJson.Write(ProbeLevel.Low)),
                JToken.Parse(RuneJson.Write(ProbeLevel.High)),
            ],
            shape["values"]!.ToArray(),
            JToken.EqualityComparer
        );
    }
}
