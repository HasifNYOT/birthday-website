# ============================================================
#  Rebuilds playlist.js from the audio files in this folder.
#
#  - Songs already in playlist.js keep their order and title.
#  - New files are added at the end, with a title made from
#    the file name (tags like "(Lyrics)" are removed).
#  - Files that were deleted are removed from the playlist.
#
#  Run it by double-clicking update-playlist.cmd, or from PowerShell:
#    .\songs\update-playlist.ps1
# ============================================================

$ErrorActionPreference = 'Stop'
$songsDir = $PSScriptRoot
$playlistPath = Join-Path $songsDir 'playlist.js'
$audioExtensions = @('.mp3', '.m4a', '.aac', '.ogg', '.oga', '.wav', '.webm', '.flac')

function ConvertFrom-JsString([string]$s) {
    return ($s -replace "\\(.)", '$1')
}

function ConvertTo-JsString([string]$s) {
    return ($s -replace '\\', '\\' -replace "'", "\'")
}

function Get-TitleFromFile([string]$fileName) {
    $name = [IO.Path]::GetFileNameWithoutExtension($fileName)
    # Remove tags such as (Lyrics), [Official Video], (Audio), (Visualizer), (HD)
    $name = $name -replace '\s*[\(\[][^\)\]]*\b(lyrics?|official|audio|video|visuali[sz]er|hd|4k|mv)\b[^\)\]]*[\)\]]', ''
    $name = ($name -replace '_', ' ' -replace '\s{2,}', ' ').Trim()
    if ($name) { return $name } else { return [IO.Path]::GetFileNameWithoutExtension($fileName) }
}

# 1. Read the current playlist so custom titles and order are kept
$existing = New-Object System.Collections.Generic.List[object]
if (Test-Path $playlistPath) {
    $pattern = "file:\s*'((?:[^'\\]|\\.)*)'\s*,\s*title:\s*'((?:[^'\\]|\\.)*)'"
    foreach ($line in [IO.File]::ReadAllLines($playlistPath)) {
        if ($line.Trim().StartsWith('//')) { continue }
        $m = [regex]::Match($line, $pattern)
        if ($m.Success) {
            $existing.Add([pscustomobject]@{
                File  = ConvertFrom-JsString $m.Groups[1].Value
                Title = ConvertFrom-JsString $m.Groups[2].Value
            })
        }
    }
}

# 2. Find the audio files in this folder
$files = Get-ChildItem -LiteralPath $songsDir -File |
    Where-Object { $audioExtensions -contains $_.Extension.ToLower() } |
    Sort-Object Name |
    ForEach-Object { $_.Name }

# 3. Keep existing songs that still exist, then append new ones
$songs = New-Object System.Collections.Generic.List[object]
$removed = @()
foreach ($song in $existing) {
    if ($files -contains $song.File) { $songs.Add($song) } else { $removed += $song.File }
}
$added = @()
foreach ($file in $files) {
    if (-not ($songs | Where-Object { $_.File -eq $file })) {
        $songs.Add([pscustomobject]@{ File = $file; Title = (Get-TitleFromFile $file) })
        $added += $file
    }
}

# 4. Write playlist.js (UTF-8 without BOM)
$lines = @(
    '// ============================================================'
    '//  PLAYLIST'
    '//  1. Put your song files (.mp3) in this "songs" folder.'
    '//  2. Double-click update-playlist.cmd to refresh this list,'
    '//     or add one line per song below: the file name and its title.'
    '//  Songs play in this order, then start again from the top.'
    '//  You can change titles and reorder lines; the update keeps them.'
    '// ============================================================'
    'window.PLAYLIST = ['
)
foreach ($song in $songs) {
    $lines += "  { file: '$(ConvertTo-JsString $song.File)', title: '$(ConvertTo-JsString $song.Title)' },"
}
$lines += '];'
[IO.File]::WriteAllText($playlistPath, (($lines -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding($false)))

# 5. Report
Write-Host "Playlist updated: $($songs.Count) song(s)." -ForegroundColor Green
foreach ($f in $added)   { Write-Host "  + added   $f" -ForegroundColor Cyan }
foreach ($f in $removed) { Write-Host "  - removed $f" -ForegroundColor Yellow }
if ($songs.Count -eq 0) { Write-Host '  No audio files found in this folder.' -ForegroundColor Yellow }
