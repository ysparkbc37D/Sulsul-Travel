# ================================================================
# Sulsul-Travel Automated Pre-flight Gatekeeper & Linter (tools-verify.ps1)
# ================================================================
$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host " [FLY] Sulsul-Travel Automated Pre-flight Gatekeeper & Linter" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan

$baseDir = $PSScriptRoot

$indexHtmlPath = Join-Path $baseDir "index.html"
$swJsPath = Join-Path $baseDir "sw.js"
$manifestPath = Join-Path $baseDir "manifest.webmanifest"
$kbPath = Join-Path $baseDir "kb-travel.js"
$changelogPath = Join-Path $baseDir "CHANGELOG.md"
$devPath = Join-Path $baseDir "DEVELOPMENT.md"
$readmePath = Join-Path $baseDir "README.md"
$servePath = Join-Path $baseDir "tools-serve.ps1"
$mapImgPath = Join-Path $baseDir "south_america_illustrated_map.jpg"
$mediaPath = Join-Path $baseDir "js\infrastructure\storage\media-repository.js"
$compressionPath = Join-Path $baseDir "js\infrastructure\storage\photo-compression.js"

# Detect Sulsul Chronicle (술술트래블신록.md) regardless of console encoding
$sillokFile = Get-ChildItem -Path $baseDir -Filter "*.md" | Where-Object { $_.Name -notmatch "^(CHANGELOG|DEVELOPMENT|README)" } | Select-Object -First 1
$sillokPath = if ($sillokFile) { $sillokFile.FullName } else { Join-Path $baseDir "술술트래블신록.md" }

$icon192 = Join-Path $baseDir "icons\icon-192.png"
$icon512 = Join-Path $baseDir "icons\icon-512.png"
$iconApple = Join-Path $baseDir "icons\apple-touch-icon.png"
$iconMask192 = Join-Path $baseDir "icons\icon-maskable-192.png"
$iconMask512 = Join-Path $baseDir "icons\icon-maskable-512.png"

$dkpRegistry = Join-Path $baseDir "js\destinations\destination-registry.js"
$dkpDefault = Join-Path $baseDir "js\destinations\pack-default.js"
$dkpSouthAmerica = Join-Path $baseDir "js\destinations\pack-south-america.js"
$dkpYunnan = Join-Path $baseDir "js\destinations\pack-yunnan.js"

$allPassed = $true

function Report-Gate($name, $passed, $details) {
    if ($passed) {
        Write-Host "  [ PASS ] $name" -ForegroundColor Green
        if ($details) { Write-Host "           $details" -ForegroundColor Gray }
    } else {
        Write-Host "  [ FAIL ] $name" -ForegroundColor Red
        if ($details) { Write-Host "           $details" -ForegroundColor Yellow }
        $script:allPassed = $false
    }
}

# ---------------------------------------------------------------
# [Gate 1/5] Checking Essential Files
# ---------------------------------------------------------------
Write-Host ""
Write-Host "[1/5] Checking Essential Repository, DKP Modules & PWA Asset Files..." -ForegroundColor Yellow

$coreFiles = @(
    $indexHtmlPath, $swJsPath, $manifestPath, $kbPath, 
    $changelogPath, $sillokPath, $devPath, $readmePath, 
    $servePath, $mapImgPath, $icon192, $icon512, $iconApple, 
    $iconMask192, $iconMask512,
    $dkpRegistry, $dkpDefault, $dkpSouthAmerica, $dkpYunnan, $mediaPath
)

$missingFiles = @()
foreach ($f in $coreFiles) {
    if (-not (Test-Path $f)) {
        $missingFiles += (Split-Path $f -Leaf)
    }
}
$sillokName = if ($sillokFile) { $sillokFile.Name } else { "술술트래블신록.md" }
Report-Gate "All Core Repository, DKP Knowledge Packs & Icon Assets Exist" ($missingFiles.Count -eq 0) "Checked: $($coreFiles.Count) files (Chronicle: $sillokName) $(if($missingFiles){'| Missing: ' + ($missingFiles -join ', ')})"

# ---------------------------------------------------------------
# [Gate 2/5] Verifying Version Consistency Across Sources
# ---------------------------------------------------------------
Write-Host ""
Write-Host "[2/5] Verifying Version Synchronization Across Sources..." -ForegroundColor Yellow

$indexContent = if (Test-Path $indexHtmlPath) { Get-Content -Raw -Path $indexHtmlPath -Encoding UTF8 } else { "" }
$swContent = if (Test-Path $swJsPath) { Get-Content -Raw -Path $swJsPath -Encoding UTF8 } else { "" }
$clContent = if (Test-Path $changelogPath) { Get-Content -Raw -Path $changelogPath -Encoding UTF8 } else { "" }
$sillokContent = if (Test-Path $sillokPath) { Get-Content -Raw -Path $sillokPath -Encoding UTF8 } else { "" }
$mediaContent = if (Test-Path $mediaPath) { Get-Content -Raw -Path $mediaPath -Encoding UTF8 } else { "" }
$compressionContent = if (Test-Path $compressionPath) { Get-Content -Raw -Path $compressionPath -Encoding UTF8 } else { "" }

$mIndex = [regex]::Match($indexContent, "const APP_VER\s*=\s*'([^']+)'")
$appVer = if ($mIndex.Success) { $mIndex.Groups[1].Value } else { "UNKNOWN" }

$mBadge = [regex]::Match($indexContent, 'id="app-ver-badge"[^>]*>v([^<]+)<')
$badgeVer = if ($mBadge.Success) { $mBadge.Groups[1].Value } else { "UNKNOWN" }

$mSw = [regex]::Match($swContent, "const V\s*=\s*'st-shell-v([^']+)'")
$swVer = if ($mSw.Success) { $mSw.Groups[1].Value } else { "UNKNOWN" }

$mCl = [regex]::Match($clContent, "##\s*\[v([0-9\.]+)\]")
$clVer = if ($mCl.Success) { $mCl.Groups[1].Value } else { "UNKNOWN" }

$mSillok = [regex]::Match($sillokContent, "(?m)^###\s*\[[^\]]+\].*?\(v([0-9\.]+)\)\s*$")
$sillokVer = if ($mSillok.Success) { $mSillok.Groups[1].Value } else { "UNKNOWN" }

$verMatch = ($appVer -eq $swVer) -and ($appVer -eq $clVer) -and ($appVer -eq $badgeVer) -and ($appVer -eq $sillokVer) -and ($appVer -ne "UNKNOWN")
$details = "App: v$appVer | Badge: v$badgeVer | SW: v$swVer | Changelog: v$clVer | Chronicle: v$sillokVer"
Report-Gate "Version Synchronization (v$appVer)" $verMatch $details

# Node-based gates: write boundary / global state / HTML escape lint, and release version vs last tag.
$nodeExe = $null
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($nodeCmd) { $nodeExe = $nodeCmd.Source }
if (-not $nodeExe) {
    $bundledNode = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
    if (Test-Path $bundledNode) { $nodeExe = $bundledNode }
}
if ($nodeExe) {
    $lintOut = (& $nodeExe (Join-Path $baseDir "tools\lint-boundaries.cjs") 2>&1 | Out-String).Trim()
    Report-Gate "Write Boundary, Global State & HTML Escape Lint (tools/lint-boundaries.cjs)" ($LASTEXITCODE -eq 0) $lintOut
    $releaseOut = (& $nodeExe (Join-Path $baseDir "tools\check-release.cjs") 2>&1 | Out-String).Trim()
    Report-Gate "Release Version vs Last Tag (tools/check-release.cjs)" ($LASTEXITCODE -eq 0) $releaseOut
} else {
    Report-Gate "Node.js Runtime for Boundary & Release Gates" $false "node was not found on PATH or in the bundled runtime folder"
}

# ---------------------------------------------------------------
# [Gate 3/5] Selected Invariant Laws Validation
# ---------------------------------------------------------------
Write-Host ""
Write-Host "[3/5] Invariant Laws (DOM IDs, Fallback AI & Aspect-Preserving Media)..." -ForegroundColor Yellow

# R-10: Mandatory DOM IDs
$mandatoryIds = @(
    'lifetime-analytics', 'trip-cards-grid', 'modal-create-trip',
    'view-hub', 'view-workspace', 'top-analytics', 'app-ver-badge', 'header-trip-name',
    'tab-content-plan', 'tab-content-expenses', 'tab-content-journal', 'tab-content-checklist',
    'nav-tab-plan', 'nav-tab-journal', 'nav-tab-expenses', 'nav-tab-sync',
    'chk-mep-rate', 'modal-spot', 'modal-expense', 'modal-ai-trip', 
    'modal-ai-chat', 'modal-confirm-delete', 'modal-install-guide', 
    'modal-share-room', 'cfg-gemini-key', 'modal-pdf-report', 'gps-radar-card'
)
$missingIds = @()
foreach ($id in $mandatoryIds) {
    if ($indexContent -notmatch "id=['`"]$id['`"]") {
        $missingIds += $id
    }
}
Report-Gate "Mandatory DOM IDs Intact (R-10)" ($missingIds.Count -eq 0) "Checked: $($mandatoryIds.Count) IDs $(if($missingIds){'| Missing: ' + ($missingIds -join ', ')})"

# R-5: Gemini Free-Tier Multi-Model Fallback Chain
$aiEnginePath = Join-Path $baseDir "js\application\ai-engine.js"
$aiEngineContent = if (Test-Path $aiEnginePath) { Get-Content -Path $aiEnginePath -Raw -Encoding UTF8 } else { "" }
$r5Content = $indexContent + "`n" + $aiEngineContent
$hasGemini31Lite = $r5Content -match "gemini-3.1-flash-lite"
$hasGemini35Lite = $r5Content -match "gemini-3.5-flash-lite"
$hasGemini35Flash = $r5Content -match "gemini-3.5-flash"
$has3TierFallback = $hasGemini31Lite -and $hasGemini35Lite -and $hasGemini35Flash
Report-Gate "Gemini Free-Tier 3-Tier Multi-Model Fallback Chain (R-5)" $has3TierFallback "3.1-flash-lite: $hasGemini31Lite | 3.5-flash-lite: $hasGemini35Lite | 3.5-flash: $hasGemini35Flash"

# R-4: Keep the archival aspect ratio; generate thumbnails separately.
# Gate 4 exercises real landscape/portrait uploads rather than requiring a crop.
$hasMediaPolicy = ($indexContent -match "js/infrastructure/storage/photo-compression\.js") -and ($mediaContent -match "PhotoCompression") -and ($compressionContent -match "maxDimension: 1280") -and ($compressionContent -match "minShortEdge: 1000") -and ($compressionContent -match "maxDimension: 320") -and ($mediaContent -match "original, thumbnail")
Report-Gate "Archival Photo / Separate Thumbnail Pipeline (R-4)" $hasMediaPolicy "Photo max edge: 1280px | Document short edge: 1000px | Thumbnail: 320px | IndexedDB Blob + JSON fallback"

# R-6: MEP Exchange Rate Switch
$hasMepSwitch = $indexContent -match "chk-mep-rate"
Report-Gate "Argentina MEP Exchange Rate Invariant (R-6)" $hasMepSwitch "MEP switch and factor logic present"

# Namespace
$hasNamespace = $indexContent -match "window\.SulsulTravel"
Report-Gate "Global SulsulTravel Namespace Exposed" $hasNamespace "window.SulsulTravel accessible"

# ---------------------------------------------------------------
# [Gate 4/5] Headless Browser V8 Engine Parsing & Runtime Error Trap
# ---------------------------------------------------------------
Write-Host ""
Write-Host "[4/5] Headless Microsoft Edge V8 Engine Parsing & Error Trap..." -ForegroundColor Yellow

$edgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edgePath)) { $edgePath = "C:\Program Files\Microsoft\Edge\Application\msedge.exe" }

if (Test-Path $edgePath) {
    $tempHarness = Join-Path $baseDir "temp_verify_harness.html"
    $tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
    $tempProfile = Join-Path $tempRoot ("sulsul-edge-verify-" + [System.Guid]::NewGuid().ToString("N"))
    [void](New-Item -ItemType Directory -Path $tempProfile -Force)
    $errorTrap = '<script>window.__errors = []; window.onerror = function(m, u, l){ window.__errors.push(m + "@" + l); };</script>'
    $checkSnippet = '<script>window.addEventListener("DOMContentLoaded", function(){ var d = document.createElement("div"); d.id = "V8_GATE_CHECK"; d.setAttribute("data-sulsul", typeof window.SulsulTravel !== "undefined"); d.setAttribute("data-ver", window.SulsulTravel ? window.SulsulTravel.version : ""); d.setAttribute("data-errs", (window.__errors||[]).length); document.body.appendChild(d); });</script>'

    # Inject trap into top of index.html
    $harnessContent = $indexContent.Replace('<head>', "<head>`n  $errorTrap`n  $checkSnippet")
    [System.IO.File]::WriteAllText($tempHarness, $harnessContent, [System.Text.Encoding]::UTF8)

    try {
        $fileUri = [System.Uri]::new($tempHarness).AbsoluteUri
        $portProbe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
        $portProbe.Start()
        $debugPort = ([System.Net.IPEndPoint]$portProbe.LocalEndpoint).Port
        $portProbe.Stop()

        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $edgePath
        $psi.Arguments = "--headless=new --disable-gpu --no-first-run --disable-default-apps --disable-extensions --allow-file-access-from-files --remote-debugging-port=$debugPort --remote-allow-origins=* --user-data-dir=`"$tempProfile`" `"$fileUri`""
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true

        $proc = [System.Diagnostics.Process]::Start($psi)
        $pageTarget = $null
        $browserInfo = $null
        $discoveryDeadline = [DateTime]::UtcNow.AddSeconds(12)
        do {
            try {
                $targets = Invoke-RestMethod -Uri "http://127.0.0.1:$debugPort/json/list" -TimeoutSec 2
                $browserInfo = Invoke-RestMethod -Uri "http://127.0.0.1:$debugPort/json/version" -TimeoutSec 2
                $pageTarget = $null
                foreach ($candidate in $targets) {
                    if ($candidate.type -eq "page" -and $candidate.url -eq $fileUri) {
                        $pageTarget = $candidate
                        break
                    }
                }
                if (-not $pageTarget) {
                    foreach ($candidate in $targets) {
                        if ($candidate.type -eq "page") {
                            $pageTarget = $candidate
                            break
                        }
                    }
                }
            } catch {
                $pageTarget = $null
            }
            if (-not $pageTarget) { Start-Sleep -Milliseconds 250 }
        } while (-not $pageTarget -and [DateTime]::UtcNow -lt $discoveryDeadline)

        if (-not $pageTarget -or -not $pageTarget.webSocketDebuggerUrl) {
            throw "Edge DevTools endpoint did not expose the verification page within 12 seconds."
        }
        $pageSocketUrl = "$($pageTarget.webSocketDebuggerUrl)"

        # Emulation overrides belong to a CDP session. Reconnecting for each
        # command resets the 360px viewport before Runtime.evaluate reads it.
        $cdpSockets = @{}
        function Invoke-CdpCommand {
            param(
                [Parameter(Mandatory=$true)][string]$WebSocketUrl,
                [Parameter(Mandatory=$true)][string]$Method,
                [hashtable]$Params = @{}
            )

            $socket = $cdpSockets[$WebSocketUrl]
            $timeout = [System.Threading.CancellationTokenSource]::new()
            $timeout.CancelAfter(8000)
            try {
                if (-not $socket -or $socket.State -ne [System.Net.WebSockets.WebSocketState]::Open) {
                    if ($socket) { $socket.Dispose() }
                    $socket = [System.Net.WebSockets.ClientWebSocket]::new()
                    # Do not route loopback CDP traffic through a system proxy.
                    $socket.Options.Proxy = [System.Net.GlobalProxySelection]::GetEmptyWebProxy()
                    $socketUri = [System.Uri]::new($WebSocketUrl, [System.UriKind]::Absolute)
                    if (-not $socketUri.IsAbsoluteUri) { throw "DevTools returned an invalid websocket URL: $WebSocketUrl" }
                    $socket.ConnectAsync($socketUri, $timeout.Token).GetAwaiter().GetResult()
                    $cdpSockets[$WebSocketUrl] = $socket
                }
                $request = @{ id = 1; method = $Method; params = $Params }
                $requestBytes = [System.Text.Encoding]::UTF8.GetBytes(($request | ConvertTo-Json -Compress -Depth 12))
                $requestSegment = [System.ArraySegment[byte]]::new($requestBytes)
                $socket.SendAsync($requestSegment, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $timeout.Token).GetAwaiter().GetResult()

                while ($true) {
                    $stream = [System.IO.MemoryStream]::new()
                    do {
                        $buffer = [byte[]]::new(65536)
                        $receiveSegment = [System.ArraySegment[byte]]::new($buffer)
                        $received = $socket.ReceiveAsync($receiveSegment, $timeout.Token).GetAwaiter().GetResult()
                        if ($received.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
                            throw "DevTools websocket closed before returning a response."
                        }
                        $stream.Write($buffer, 0, $received.Count)
                    } while (-not $received.EndOfMessage)

                    $message = [System.Text.Encoding]::UTF8.GetString($stream.ToArray()) | ConvertFrom-Json
                    $stream.Dispose()
                    if ($message.id -eq 1) {
                        if ($message.error) { throw "CDP $Method failed: $($message.error.message)" }
                        return $message
                    }
                }
            } catch {
                if ($socket) { $socket.Dispose() }
                [void]$cdpSockets.Remove($WebSocketUrl)
                throw
            } finally {
                $timeout.Dispose()
            }
        }

        $evaluation = @'
new Promise(function(resolve) {
  function readGate() {
    setTimeout(function() {
      var node = document.getElementById("V8_GATE_CHECK");
      resolve(JSON.stringify({
        ready: document.readyState,
        sulsul: !!(node && node.getAttribute("data-sulsul") === "true"),
        ver: node ? node.getAttribute("data-ver") : "",
        errors: node ? Number(node.getAttribute("data-errs")) : -1,
        errList: window.__errors || []
      }));
    }, 750);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", readGate, { once: true });
  } else {
    readGate();
  }
})
'@
        $cdpResponse = Invoke-CdpCommand -WebSocketUrl $pageSocketUrl -Method "Runtime.evaluate" -Params @{
            expression = $evaluation
            awaitPromise = $true
            returnByValue = $true
        }
        if ($cdpResponse.result.exceptionDetails) {
            throw "V8 evaluation failed: $($cdpResponse.result.exceptionDetails.text)"
        }

        $gateResult = $cdpResponse.result.result.value | ConvertFrom-Json
        $sulsulReady = [bool]$gateResult.sulsul
        $v8Ver = [string]$gateResult.ver
        $errCount = [int]$gateResult.errors
        $errDetail = if ($gateResult.errList) { " | Error Detail: " + ($gateResult.errList -join " ; ") } else { "" }
        # External CDN assets can leave a valid app at "interactive" while they
        # finish. The injected gate itself proves DOMContentLoaded has fired.
        $v8Pass = ($gateResult.ready -ne "loading") -and $sulsulReady -and ($errCount -eq 0) -and ($v8Ver -eq $appVer)
        Report-Gate "Headless Edge V8 Engine Parsing & Zero Runtime Errors" $v8Pass "Ready: $($gateResult.ready) | SulsulTravel: $sulsulReady | V8 Ver: v$v8Ver | Runtime Errors: $errCount$errDetail"

        $photoEvaluation = @'
(async function () {
  var api = window.SulsulTravel && window.SulsulTravel.MediaRepository;
  var repo = window.SulsulTravel && window.SulsulTravel.mediaRepository;
  if (!api || !repo) return JSON.stringify({ error: 'MediaRepository unavailable' });
  var result = [];
  for (var size of [[3200, 1800], [1800, 3200]]) {
    var canvas = document.createElement('canvas'); canvas.width = size[0]; canvas.height = size[1];
    var ctx = canvas.getContext('2d'); ctx.fillStyle = '#527b6c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
    var prepared = await repo.prepare(new File([blob], 'gate-photo.png', { type: 'image/png' }), { store: false });
    var full = new Image(), thumb = new Image(); full.src = prepared.source; thumb.src = prepared.thumbnail;
    await Promise.all([full.decode(), thumb.decode()]);
    result.push({ full: [full.naturalWidth, full.naturalHeight], thumb: [thumb.naturalWidth, thumb.naturalHeight],
      compatible: api.photoSource({ photos: [prepared.source] }) === prepared.source });
  }
  return JSON.stringify(result);
})()
'@
        $photoResponse = Invoke-CdpCommand -WebSocketUrl $pageSocketUrl -Method "Runtime.evaluate" -Params @{ expression = $photoEvaluation; awaitPromise = $true; returnByValue = $true }
        if ($photoResponse.result.exceptionDetails) { throw "R-4 photo evaluation failed: $($photoResponse.result.exceptionDetails.text)" }
        $photoResult = $photoResponse.result.result.value | ConvertFrom-Json
        $photoPass = ($photoResult.Count -eq 2) -and ($photoResult[0].full[0] -eq 1280) -and ($photoResult[0].full[1] -eq 720) -and ($photoResult[1].full[0] -eq 720) -and ($photoResult[1].full[1] -eq 1280) -and ($photoResult[0].thumb[0] -eq 320) -and ($photoResult[0].thumb[1] -eq 180) -and ($photoResult[1].thumb[0] -eq 180) -and ($photoResult[1].thumb[1] -eq 320) -and $photoResult[0].compatible -and $photoResult[1].compatible
        Report-Gate "Landscape/Portrait Aspect Ratio & JSON Photo Compatibility (R-4)" $photoPass ($photoResponse.result.result.value)

        # ---------------------------------------------------------------
        # [Gate 5/5] Mobile 360px Viewport Zero-Horizontal-Overflow & UI Integrity (R-16)
        # ---------------------------------------------------------------
        Write-Host ""
        Write-Host "[5/5] Mobile 360px Viewport Zero-Horizontal-Overflow & UI Integrity (R-16)..." -ForegroundColor Yellow

        # Force Mobile 360px viewport simulation via CDP
        $overrideParams = @{
            width = 360
            height = 780
            deviceScaleFactor = 2
            mobile = $true
        }
        [void](Invoke-CdpCommand -WebSocketUrl $pageSocketUrl -Method "Emulation.setDeviceMetricsOverride" -Params $overrideParams)

        $mobileEval = @'
new Promise(function(resolve) {
  try {
    // 1. Switch to list mode and force render
    if (typeof State !== 'undefined') {
      // An empty profile has no cards and no filters to measure: use one in-memory synthetic trip (never saved).
      if (!State.trips.length) State.trips = [SulsulTravel.TripAdapter.normalizeTrip({ id: 'gate-synthetic', title: 'Synthetic gate trip', startDate: '2030-04-01', durationDays: 2, countries: ['Gate'], cities: ['Gate City'], currency: 'KRW', days: [{ id: 'g1', dayNum: 1, spots: [] }, { id: 'g2', dayNum: 2, spots: [] }] })];
      State.hubViewMode = 'list';
      if (window.SulsulTravel && SulsulTravel.HubView) SulsulTravel.HubView.renderCards();
      // Filters are collapsed while there are few trips (v2.6.8): open them the way a user does.
      var filterPanel = document.getElementById('hub-filter-panel');
      if (filterPanel && filterPanel.hidden) document.getElementById('hub-filter-toggle').click();
    }
    setTimeout(function() {
      var winW = window.innerWidth;
      var docW = document.documentElement.scrollWidth;
      var listOverflow = docW > winW;

      // Verify useful filter controls, including an optional disclosure.
      var countrySelect = document.getElementById('hub-filter-country');
      var citySelect = document.getElementById('hub-filter-city');
      var conceptSelect = document.getElementById('hub-filter-concept');
      var filterDetails = countrySelect ? countrySelect.closest('details') : null;
      if (filterDetails) filterDetails.open = true;
      var filtersFit = [countrySelect, citySelect, conceptSelect].every(function(control) {
        if (!control || control.offsetParent === null) return false;
        var rect = control.getBoundingClientRect();
        return rect.left >= -1 && rect.right <= winW + 1 && rect.height >= 44;
      });

      // Check duplicate buttons presence (R-16 strict rule: must be 0)
      var dupBtns = document.querySelectorAll('button[onclick*="duplicateTrip"], button[title*="복제"]');

      // Check card clipping in list mode
      var cards = document.querySelectorAll('#trip-cards-grid > div');
      var overflowCards = 0;
      var clippedBtns = 0;
      var clippingDetails = [];

      cards.forEach(function(card, idx) {
        if (card.scrollWidth > card.clientWidth + 1) {
          overflowCards++;
          clippingDetails.push('Card#' + idx + ' overflow (' + card.scrollWidth + '>' + card.clientWidth + ')');
        }
        var btns = card.querySelectorAll('button');
        btns.forEach(function(b) {
          var r = b.getBoundingClientRect();
          if (r.right > winW + 2) {
            clippedBtns++;
            clippingDetails.push('Btn[' + (b.title || b.innerText || 'btn') + '] clipped (right:' + Math.round(r.right) + '>' + winW + ')');
          }
        });
      });

      // 2. Also verify grid mode
      if (typeof State !== 'undefined') {
        State.hubViewMode = 'grid';
        if (window.SulsulTravel && SulsulTravel.HubView) SulsulTravel.HubView.renderCards();
      }
      var gridDocW = document.documentElement.scrollWidth;
      var gridOverflow = gridDocW > winW;

      resolve(JSON.stringify({
        winW: winW,
        listDocW: docW,
        cardCount: cards.length,
        gridDocW: gridDocW,
        hasDocOverflow: (listOverflow || gridOverflow),
        filtersFit: filtersFit,
        duplicateBtns: dupBtns.length,
        overflowCards: overflowCards,
        clippedBtns: clippedBtns,
        clippingDetails: clippingDetails
      }));
    }, 450);
  } catch (err) {
    resolve(JSON.stringify({ error: err.message }));
  }
})
'@
        $mobileResponse = Invoke-CdpCommand -WebSocketUrl $pageSocketUrl -Method "Runtime.evaluate" -Params @{
            expression = $mobileEval
            awaitPromise = $true
            returnByValue = $true
        }
        if ($mobileResponse.result.exceptionDetails) {
            throw "Mobile 360px evaluation failed: $($mobileResponse.result.exceptionDetails.text)"
        }
        $mResult = $mobileResponse.result.result.value | ConvertFrom-Json
        if ($mResult.error) { throw "Mobile evaluation script error: $($mResult.error)" }

        $mPass = ($mResult.cardCount -ge 1) -and ([Math]::Abs($mResult.winW - 360) -le 1) -and (-not $mResult.hasDocOverflow) -and ($mResult.overflowCards -eq 0) -and ($mResult.clippedBtns -eq 0) -and ($mResult.duplicateBtns -eq 0) -and $mResult.filtersFit
        $mDetails = "DocW: List $($mResult.listDocW)px, Grid $($mResult.gridDocW)px / WinW: $($mResult.winW)px (must be 360px) | Filter controls visible/contained/44px: $($mResult.filtersFit) | Cards: $($mResult.cardCount) | Duplicate Btns: $($mResult.duplicateBtns) | Clipped: $($mResult.clippedBtns)"
        if ($mResult.clippingDetails -and $mResult.clippingDetails.Count -gt 0) {
            $mDetails += " | Details: " + ($mResult.clippingDetails -join ", ")
        }
        Report-Gate "Mobile 360px Zero-Horizontal-Overflow & UI Integrity (R-16)" $mPass $mDetails

        if ($browserInfo.webSocketDebuggerUrl) {
            $browserSocketUrl = "$($browserInfo.webSocketDebuggerUrl)"
            try { [void](Invoke-CdpCommand -WebSocketUrl $browserSocketUrl -Method "Browser.close") } catch {}
        }
    } catch {
        Report-Gate "Headless Edge V8 Execution" $false $_.Exception.Message
    } finally {
        if ($cdpSockets) { foreach ($socket in $cdpSockets.Values) { $socket.Dispose() } }
        if ($proc -and -not $proc.HasExited) {
            try { $proc.Kill($true) } catch { try { $proc.Kill() } catch {} }
            try { [void]$proc.WaitForExit(3000) } catch {}
        }
        if (Test-Path $tempHarness) { Remove-Item $tempHarness -Force }
        if (Test-Path $tempProfile) {
            $resolvedProfile = [System.IO.Path]::GetFullPath($tempProfile)
            $profileLeaf = Split-Path $resolvedProfile -Leaf
            if ($resolvedProfile.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase) -and $profileLeaf.StartsWith("sulsul-edge-verify-")) {
                for ($cleanupAttempt = 0; $cleanupAttempt -lt 12 -and (Test-Path -LiteralPath $resolvedProfile); $cleanupAttempt++) {
                    Remove-Item -LiteralPath $resolvedProfile -Recurse -Force -ErrorAction SilentlyContinue
                    if (Test-Path -LiteralPath $resolvedProfile) { Start-Sleep -Milliseconds 250 }
                }
            }
        }
    }
} else {
    Write-Host "  [ SKIP ] Microsoft Edge not found at standard path, skipped V8 headless execution." -ForegroundColor DarkYellow
}

# ---------------------------------------------------------------
# Final Summary
# ---------------------------------------------------------------
Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
if ($allPassed) {
    Write-Host " [PASS-ALL] ALL GATES PASSED: Sulsul-Travel v$appVer passed all configured gates." -ForegroundColor Green
} else {
    Write-Host " [FAIL-WARN] GATE CHECKS FAILED: Please resolve the issues above before releasing." -ForegroundColor Red
}
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

if (-not $allPassed) { exit 1 }
