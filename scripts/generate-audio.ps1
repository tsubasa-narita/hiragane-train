[CmdletBinding()]
param(
    [string]$OutputRoot = (Join-Path $PSScriptRoot '..\assets\audio'),
    [string]$VoiceName = 'Microsoft Haruka Desktop - Japanese',
    [ValidateRange(-5, 3)][int]$Rate = -1,
    [switch]$Force,
    [switch]$VerifyOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$OutputRoot = [IO.Path]::GetFullPath($OutputRoot)
$KanaRoot = Join-Path $OutputRoot 'kana'
$PromptRoot = Join-Path $OutputRoot 'prompts'

function Convert-CodePoint([string]$Hex) { return [char][Convert]::ToInt32($Hex, 16) }
function Convert-Utf8Base64([string]$Value) { return [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Value)) }

# Keep this PowerShell 5.1 compatible: the script is ASCII-only and constructs
# Japanese strings at runtime, so a UTF-8 BOM is not required.
$Kana = [ordered]@{
    a=(Convert-CodePoint '3042'); i=(Convert-CodePoint '3044'); u=(Convert-CodePoint '3046'); e=(Convert-CodePoint '3048'); o=(Convert-CodePoint '304A')
    ka=(Convert-CodePoint '304B'); ki=(Convert-CodePoint '304D'); ku=(Convert-CodePoint '304F'); ke=(Convert-CodePoint '3051'); ko=(Convert-CodePoint '3053')
    sa=(Convert-CodePoint '3055'); shi=(Convert-CodePoint '3057'); su=(Convert-CodePoint '3059'); se=(Convert-CodePoint '305B'); so=(Convert-CodePoint '305D')
    ta=(Convert-CodePoint '305F'); chi=(Convert-CodePoint '3061'); tsu=(Convert-CodePoint '3064'); te=(Convert-CodePoint '3066'); to=(Convert-CodePoint '3068')
    na=(Convert-CodePoint '306A'); ni=(Convert-CodePoint '306B'); nu=(Convert-CodePoint '306C'); ne=(Convert-CodePoint '306D'); no=(Convert-CodePoint '306E')
    ha=(Convert-CodePoint '306F'); hi=(Convert-CodePoint '3072'); fu=(Convert-CodePoint '3075'); he=(Convert-CodePoint '3078'); ho=(Convert-CodePoint '307B')
    ma=(Convert-CodePoint '307E'); mi=(Convert-CodePoint '307F'); mu=(Convert-CodePoint '3080'); me=(Convert-CodePoint '3081'); mo=(Convert-CodePoint '3082')
    ya=(Convert-CodePoint '3084'); yu=(Convert-CodePoint '3086'); yo=(Convert-CodePoint '3088')
    ra=(Convert-CodePoint '3089'); ri=(Convert-CodePoint '308A'); ru=(Convert-CodePoint '308B'); re=(Convert-CodePoint '308C'); ro=(Convert-CodePoint '308D')
    wa=(Convert-CodePoint '308F'); wo=(Convert-CodePoint '3092'); n=(Convert-CodePoint '3093')
    ga=(Convert-CodePoint '304C'); gi=(Convert-CodePoint '304E'); gu=(Convert-CodePoint '3050'); ge=(Convert-CodePoint '3052'); go=(Convert-CodePoint '3054')
    za=(Convert-CodePoint '3056'); ji=(Convert-CodePoint '3058'); zu=(Convert-CodePoint '305A'); ze=(Convert-CodePoint '305C'); zo=(Convert-CodePoint '305E')
    da=(Convert-CodePoint '3060'); dji=(Convert-CodePoint '3062'); dzu=(Convert-CodePoint '3065'); de=(Convert-CodePoint '3067'); do=(Convert-CodePoint '3069')
    ba=(Convert-CodePoint '3070'); bi=(Convert-CodePoint '3073'); bu=(Convert-CodePoint '3076'); be=(Convert-CodePoint '3079'); bo=(Convert-CodePoint '307C')
    pa=(Convert-CodePoint '3071'); pi=(Convert-CodePoint '3074'); pu=(Convert-CodePoint '3077'); pe=(Convert-CodePoint '307A'); po=(Convert-CodePoint '307D')
}

$Prompts = [ordered]@{
    choose=(Convert-Utf8Base64 '44GK44Go44KSIOOBjeOBhOOBpuOAgeOCguOBmOOCkiDjgYjjgonjgpPjgafjga3jgII=')
    'choose-again'=(Convert-Utf8Base64 '44KC44GG44GE44Gh44Gp44CB44GN44GE44Gm44G/44KI44GG44CC')
    correct=(Convert-Utf8Base64 '44Gn44GN44Gf44Gt44CC')
    great=(Convert-Utf8Base64 '44GZ44GU44GE44CB44Gw44Gj44Gh44KK44CC')
    almost=(Convert-Utf8Base64 '44GK44GX44GE44CC44KC44GG44GZ44GT44GX44Gg44KI44CC')
    departure=(Convert-Utf8Base64 '44GX44KF44Gj44Gx44GkIOOBl+OCk+OBk+OBhuOAgg==')
    arrival=(Convert-Utf8Base64 '44GI44GN44GrIOOBqOOBhuOBoeOCg+OBj+OAgg==')
    trace=(Convert-Utf8Base64 '44KG44Gz44Gn44CB44Gb44KT44KN44KSIOOBquOBnuOBo+OBpuOBreOAgg==')
    'word-initial'=(Convert-Utf8Base64 '44GI44GuIOOBk+OBqOOBsOOBr+OAgeOBquOBq+OBriDjgoLjgZjjgYvjgokg44Gv44GY44G+44KL44GL44Gq44CC')
    ticket=(Convert-Utf8Base64 '44GK44Gq44GYIOOCguOBmOOBriDjgY3jgaPjgbfjgpIg44G/44Gk44GR44Gm44Gt44CC')
    carriage=(Convert-Utf8Base64 '44KC44GY44GuIOOBmOOCheOCk+OBsOOCk+OBq+OAgeOBi+OBl+OCg+OCkiDjgaTjgarjgZLjgojjgYbjgII=')
    platform=(Convert-Utf8Base64 '44GK44Go44GoIOOBiuOBquOBmCDjgoLjgZjjga4g44Gn44KT44GX44KD44GvIOOBqeOCjOOBi+OBquOAgg==')
}

function Get-SapiVoices {
    $probe = New-Object -ComObject SAPI.SpVoice
    $tokens = $probe.GetVoices()
    $result = for ($index = 0; $index -lt $tokens.Count; $index++) {
        $token = $tokens.Item($index)
        [PSCustomObject]@{ Name=$token.GetDescription(); Token=$token }
    }
    return @($result)
}

function Test-WaveFile([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    $item = Get-Item -LiteralPath $Path
    if ($item.Length -lt 1024) { return $false }
    $bytes = [IO.File]::ReadAllBytes($Path)
    return [Text.Encoding]::ASCII.GetString($bytes, 0, 4) -eq 'RIFF' -and
        [Text.Encoding]::ASCII.GetString($bytes, 8, 4) -eq 'WAVE'
}

function Write-SpeechFile([string]$Text, [string]$Path, $VoiceToken) {
    $stream = New-Object -ComObject SAPI.SpFileStream
    $speaker = New-Object -ComObject SAPI.SpVoice
    $speaker.Voice = $VoiceToken
    $speaker.Rate = $Rate
    $speaker.Volume = 100
    try {
        # SSFMCreateForWrite = 3. SAPI writes a browser-compatible PCM WAVE.
        $stream.Open($Path, 3, $false)
        $speaker.AudioOutputStream = $stream
        [void]$speaker.Speak($Text, 0)
        [void]$speaker.WaitUntilDone(10000)
    }
    finally {
        try { $stream.Close() } catch { }
    }
}

New-Item -ItemType Directory -Force $KanaRoot, $PromptRoot | Out-Null
$voices = @(Get-SapiVoices)
$selected = $voices | Where-Object Name -eq $VoiceName | Select-Object -First 1
if (-not $selected) {
    $selected = $voices | Where-Object { $_.Name -match 'Japanese|Haruka|Ayumi|Sayaka' } | Select-Object -First 1
}

if (-not $VerifyOnly -and -not $selected) {
    throw "No Japanese SAPI voice is available. Installed: $($voices.Name -join ', ')"
}

$clips = @(
    foreach ($item in $Kana.GetEnumerator()) {
        [PSCustomObject]@{ Kind='kana'; Key=$item.Key; Text=$item.Value; Path=(Join-Path $KanaRoot "$($item.Key).wav") }
    }
    foreach ($item in $Prompts.GetEnumerator()) {
        [PSCustomObject]@{ Kind='prompt'; Key=$item.Key; Text=$item.Value; Path=(Join-Path $PromptRoot "$($item.Key).wav") }
    }
)

if (-not $VerifyOnly) {
    foreach ($clip in $clips) {
        if (-not $Force -and (Test-WaveFile $clip.Path)) { continue }
        Write-Host "Generating $($clip.Kind)/$($clip.Key).wav"
        Write-SpeechFile $clip.Text $clip.Path $selected.Token
        if (-not (Test-WaveFile $clip.Path)) { throw "Invalid WAVE output: $($clip.Path)" }
    }
}

$checks = @($clips | ForEach-Object {
    $valid = Test-WaveFile $_.Path
    $size = if (Test-Path -LiteralPath $_.Path) { (Get-Item -LiteralPath $_.Path).Length } else { 0 }
    $relative = $_.Path.Substring($OutputRoot.TrimEnd('\').Length).TrimStart('\').Replace('\','/')
    [PSCustomObject]@{ kind=$_.Kind; key=$_.Key; file=$relative; valid=$valid; bytes=$size }
})

$report = [ordered]@{
    generatedAt = (Get-Date).ToUniversalTime().ToString('o')
    requestedVoice = $VoiceName
    selectedVoice = if ($selected) { $selected.Name } else { $null }
    availableVoices = @($voices.Name)
    rate = $Rate
    clipCount = $checks.Count
    validCount = @($checks | Where-Object valid).Count
    totalBytes = ($checks | Measure-Object bytes -Sum).Sum
    clips = $checks
}
$reportPath = Join-Path $OutputRoot 'generation-report.json'
$report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $reportPath -Encoding UTF8

if ($report.validCount -ne $report.clipCount) {
    throw "Audio verification failed: $($report.validCount)/$($report.clipCount) valid. See $reportPath"
}
Write-Host "Verified $($report.validCount) PCM WAVE clips ($($report.totalBytes) bytes) with '$($report.selectedVoice)'."
