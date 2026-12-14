# Regenerates src/data/champions.ts from Riot Data Dragon.
#
# Uses public game data only (champion names and tags). No GRID match data is
# involved, so the output is safe to commit.
#
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/fetch-champions.ps1

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ver = (Invoke-RestMethod "https://ddragon.leagueoflegends.com/api/versions.json")[0]
$data = Invoke-RestMethod "https://ddragon.leagueoflegends.com/cdn/$ver/data/en_US/champion.json"
$champs = $data.data.PSObject.Properties.Value |
  ForEach-Object { [pscustomobject]@{ id = $_.id; name = $_.name; tags = $_.tags } } |
  Sort-Object name

$out = Join-Path $PSScriptRoot "..\src\data\champions.ts"
$lines = New-Object System.Collections.Generic.List[string]

$lines.Add("// Champion roster from Riot Data Dragon $ver (public game data).")
$lines.Add("// Contains no GRID match data. Regenerate with scripts/fetch-champions.ps1.")
$lines.Add("")
$lines.Add("export interface ChampionEntry {")
$lines.Add("  readonly id: string;")
$lines.Add("  readonly name: string;")
$lines.Add("  readonly tags: readonly string[];")
$lines.Add("}")
$lines.Add("")
$lines.Add("export const CHAMPIONS: readonly ChampionEntry[] = [")
foreach ($c in $champs) {
  $n = $c.name -replace "'", "\'"
  $i = $c.id -replace "'", "\'"
  $t = ($c.tags | ForEach-Object { "'$_'" }) -join ', '
  $lines.Add("  { id: '$i', name: '$n', tags: [$t] },")
}
$lines.Add("];")
$lines.Add("")
$lines.Add("export const ALL_TAGS: readonly string[] = [...new Set(CHAMPIONS.flatMap((c) => c.tags))].sort();")
$lines.Add("")
$lines.Add("export const CHAMPION_BY_ID = new Map(CHAMPIONS.map((c) => [c.id, c]));")
$lines.Add("")
$lines.Add("export function championName(id: string): string {")
$lines.Add("  return CHAMPION_BY_ID.get(id)?.name ?? id;")
$lines.Add("}")

Set-Content -Path $out -Value $lines -Encoding UTF8
Write-Host "patch $ver -> $($champs.Count) champions -> $out"
