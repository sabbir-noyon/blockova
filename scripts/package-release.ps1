# Requires PowerShell 7, Git, PHP, a Composer PHAR, and the pinned Node.js/npm runtimes.
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $OutputDirectory,
    [Parameter(Mandatory)] [string] $Php,
    [Parameter(Mandatory)] [string] $ComposerPhar,
    [Parameter(Mandatory)] [string] $Node,
    [Parameter(Mandatory)] [string] $NpmCli,
    [string] $SourceCommit = 'HEAD',
    [switch] $UpgradeBaseline,
    [switch] $ReuseLockedNodeModules
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$output = (Resolve-Path -LiteralPath $OutputDirectory).Path
$comparison = [StringComparison]::OrdinalIgnoreCase
$separator = [IO.Path]::DirectorySeparatorChar
if (!(Test-Path -LiteralPath $output -PathType Container) -or
    $output.Equals($repo, $comparison) -or $output.StartsWith($repo + $separator, $comparison)) {
    throw 'Use an existing output directory outside the product repository.'
}
$Php = (Resolve-Path -LiteralPath $Php).Path
$ComposerPhar = (Resolve-Path -LiteralPath $ComposerPhar).Path
$Node = (Resolve-Path -LiteralPath $Node).Path
$NpmCli = (Resolve-Path -LiteralPath $NpmCli).Path
$zipPath = Join-Path $output 'blockova.zip'
$manifestPath = Join-Path $output 'blockova-manifest.json'
if ((Test-Path -LiteralPath $zipPath) -or (Test-Path -LiteralPath $manifestPath)) {
    throw 'Archive or manifest already exists. Choose a fresh output directory.'
}

function Assert-ReleaseCommand([string] $Label) {
    Write-Host "$Label exit=$LASTEXITCODE"
    if ($LASTEXITCODE -ne 0) { throw "$Label failed with exit $LASTEXITCODE." }
}

$git = @('-c', "safe.directory=$($repo.Replace('\', '/'))", '-C', $repo)
$head = & git @git rev-parse --verify --end-of-options "${SourceCommit}^{commit}"
Assert-ReleaseCommand 'Resolve source revision'
if ($head -notmatch '^[a-f0-9]{40}$') { throw 'Could not resolve one source commit.' }
if ($UpgradeBaseline -and $head -ne 'de4c9713b9d3716697ed69e8a8cf2807c85b07d6') {
    throw 'The upgrade baseline must be the accepted G5 commit.'
}
$work = Join-Path ([IO.Path]::GetTempPath()) ("blockova-pack-" + [Guid]::NewGuid().ToString('N'))
$source = Join-Path $work 'source'
$stage = Join-Path $work 'blockova'
$sourceArchive = Join-Path $work 'source.zip'
$workZip = Join-Path $work 'blockova.zip'
$linkedModules = $null
$previousPath = [Environment]::GetEnvironmentVariable('Path', 'Process')
[void] [IO.Directory]::CreateDirectory($work)

function Copy-RuntimeFile([string] $RelativePath, [string] $SourceRelativePath = $RelativePath) {
    $candidate = Join-Path $source $SourceRelativePath
    if (!(Test-Path -LiteralPath $candidate -PathType Leaf)) { throw "Missing runtime file: $SourceRelativePath" }
    $file = Get-Item -LiteralPath $candidate
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected runtime link: $SourceRelativePath" }
    $target = Join-Path $stage $RelativePath
    [void] [IO.Directory]::CreateDirectory((Split-Path -LiteralPath $target))
    [IO.File]::Copy($candidate, $target)
}

try {
    & git @git archive --format=zip "--output=$sourceArchive" $head
    Assert-ReleaseCommand 'Export tracked source'
    [IO.Compression.ZipFile]::ExtractToDirectory($sourceArchive, $source)

    $npm = Get-Content -LiteralPath (Join-Path $source 'package.json') -Raw | ConvertFrom-Json
    $composer = Get-Content -LiteralPath (Join-Path $source 'composer.lock') -Raw | ConvertFrom-Json
    if ($composer.packages.Count -ne 0) {
        throw 'The runtime manifest must be reviewed before distributing new Composer dependencies.'
    }
    $entrypoint = Get-Content -LiteralPath (Join-Path $source 'blockova.php') -Raw
    if ($entrypoint -notmatch '(?m)^\s*\* Version:\s*(?<version>\S+)\s*$' -or $Matches.version -cne $npm.version) {
        throw 'Plugin and npm version metadata must match.'
    }
    $version = $Matches.version
    if (!$UpgradeBaseline) {
        $readme = Get-Content -LiteralPath (Join-Path $source 'readme.txt') -Raw
        if ($readme -notmatch '(?m)^Stable tag:\s*(?<version>\S+)\s*$' -or $Matches.version -cne $version) {
            throw 'The readme stable tag must match the plugin version.'
        }
    }

    [Environment]::SetEnvironmentVariable('Path', (Split-Path -LiteralPath $Node) + [IO.Path]::PathSeparator + $previousPath, 'Process')
    $nodeVersion = & $Node --version
    Assert-ReleaseCommand 'Read Node version'
    $npmVersion = & $Node $NpmCli --version
    Assert-ReleaseCommand 'Read npm version'
    if ($nodeVersion -cne "v$($npm.engines.node)" -or $npmVersion -cne $npm.engines.npm) {
        throw "Use Node $($npm.engines.node) and npm $($npm.engines.npm) for this source commit."
    }
    $composerVersion = & $Php $ComposerPhar --version --no-ansi
    Assert-ReleaseCommand 'Read Composer version'
    Push-Location -LiteralPath $source
    try {
        if ($ReuseLockedNodeModules) {
            $workspaceLock = Get-FileHash -LiteralPath (Join-Path $repo 'package-lock.json') -Algorithm SHA256
            $sourceLock = Get-FileHash -LiteralPath (Join-Path $source 'package-lock.json') -Algorithm SHA256
            if ($workspaceLock.Hash -cne $sourceLock.Hash) { throw 'Workspace and source revision locks differ.' }
            $nodeModules = (Resolve-Path -LiteralPath (Join-Path $repo 'node_modules')).Path
            $manifest = Get-Content -LiteralPath (Join-Path $nodeModules '.package-lock.json') -Raw | ConvertFrom-Json -AsHashtable
            $locked = Get-Content -LiteralPath $sourceLock.Path -Raw | ConvertFrom-Json -AsHashtable
            foreach ($package in $manifest.packages.GetEnumerator()) {
                if (!$locked.packages.Contains($package.Key) -or
                    $locked.packages[$package.Key].version -cne $package.Value.version -or
                    $locked.packages[$package.Key].integrity -cne $package.Value.integrity) {
                    throw "Installed npm entry differs from the source revision lock: $($package.Key)"
                }
            }
            foreach ($name in $npm.devDependencies.PSObject.Properties.Name) {
                if ($manifest.packages["node_modules/$name"].version -cne $npm.devDependencies.$name -or
                    !(Test-Path -LiteralPath (Join-Path $nodeModules "$name/package.json") -PathType Leaf)) {
                    throw "Pinned direct npm build dependency is not installed: $name"
                }
            }
            $link = Join-Path $source 'node_modules'
            New-Item -ItemType Junction -Path $link -Target $nodeModules | Out-Null
            $linkedModules = $link
            Write-Host 'Reusing the installed npm tree verified against the source revision lock.'
        } else {
            & $Node $NpmCli ci --no-audit --prefer-offline
            Assert-ReleaseCommand 'Install locked npm build tools'
        }
        & $Node $NpmCli run build
        Assert-ReleaseCommand 'Build production assets'
        & $Php $ComposerPhar install --no-dev --no-interaction --no-plugins --no-scripts --prefer-dist --optimize-autoloader
        Assert-ReleaseCommand 'Generate dependency-free Composer runtime'
    } finally { Pop-Location }

    Copy-RuntimeFile 'blockova.php'
    Copy-RuntimeFile 'LICENSE'
    if ($UpgradeBaseline) {
        Copy-RuntimeFile 'THIRD-PARTY-NOTICES.txt' 'THIRD-PARTY-NOTICES.md'
    } else {
        Copy-RuntimeFile 'readme.txt'
        Copy-RuntimeFile 'THIRD-PARTY-NOTICES.txt'
    }
    foreach ($file in Get-ChildItem -LiteralPath (Join-Path $source 'includes') -File -Recurse -Filter '*.php') {
        Copy-RuntimeFile ([IO.Path]::GetRelativePath($source, $file.FullName).Replace('\', '/'))
    }
    foreach ($name in @('logo-dark.svg', 'logo.svg', 'mark-dark.svg', 'mark.svg', 'menu-dark.svg', 'menu.svg', 'welcome.css', 'welcome.js')) {
        Copy-RuntimeFile "assets/admin/$name"
    }
    Copy-RuntimeFile 'build/blocks-manifest.php'
    $blocks = @('accordion', 'accordion-item', 'content-collection', 'query-grid', 'resource-library', 'tab-item', 'tabs')
    foreach ($name in $blocks) {
        $dir = "build/blocks/$name"
        foreach ($file in @('block.json', 'index.js', 'index.asset.php')) { Copy-RuntimeFile "$dir/$file" }
        $metadata = Get-Content -LiteralPath (Join-Path $source "$dir/block.json") -Raw | ConvertFrom-Json -AsHashtable
        if ($metadata.name -cne "blockova/$name") { throw "Unexpected block name in $dir." }
        $assets = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        foreach ($field in @('editorScript', 'script', 'viewScript', 'viewScriptModule', 'editorStyle', 'style', 'viewStyle', 'render')) {
            foreach ($value in $metadata[$field]) {
                if ($value -isnot [string] -or !$value.StartsWith('file:')) { continue }
                if ($value -notmatch '^file:\./(?<asset>(?:index|view)\.js|(?:index|style-index)\.css|render\.php)$') {
                    throw "Unexpected generated asset in $dir metadata: $value"
                }
                $asset = $Matches.asset
                if ($asset -ne 'index.js') { [void] $assets.Add($asset) }
                if ($asset -eq 'view.js') { [void] $assets.Add('view.asset.php') }
                if ($asset.EndsWith('.css')) {
                    $rtl = $asset.Replace('.css', '-rtl.css')
                    [void] $assets.Add($rtl)
                }
            }
        }
        foreach ($asset in $assets) { Copy-RuntimeFile "$dir/$asset" }
    }
    Copy-RuntimeFile 'vendor/autoload.php'
    foreach ($name in @('ClassLoader.php', 'LICENSE', 'InstalledVersions.php', 'installed.php', 'installed.json',
            'autoload_classmap.php', 'autoload_namespaces.php', 'autoload_psr4.php', 'autoload_real.php', 'autoload_static.php', 'platform_check.php')) {
        Copy-RuntimeFile "vendor/composer/$name"
    }

    [string[]] $paths = Get-ChildItem -LiteralPath $stage -File -Recurse | ForEach-Object {
        [IO.Path]::GetRelativePath($stage, $_.FullName).Replace('\', '/')
    }
    [Array]::Sort($paths, [StringComparer]::Ordinal)
    $sha = [ordered] @{}
    $zip = [IO.Compression.ZipFile]::Open($workZip, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($path in $paths) {
            $file = Join-Path $stage $path
            $sha[$path] = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
            $entry = $zip.CreateEntry("blockova/$path", [IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime = [DateTimeOffset]::new(2000, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
            $entry.ExternalAttributes = 0
            $targetStream = $entry.Open()
            try {
                $sourceStream = [IO.File]::OpenRead($file)
                try { $sourceStream.CopyTo($targetStream) } finally { $sourceStream.Dispose() }
            } finally { $targetStream.Dispose() }
        }
    } finally { $zip.Dispose() }

    $zip = [IO.Compression.ZipFile]::OpenRead($workZip)
    try {
        if ($zip.Entries.Count -ne $paths.Length) { throw 'Archive file count mismatch.' }
        foreach ($path in $paths) {
            $entry = $zip.GetEntry("blockova/$path")
            if (!$entry) { throw "Missing ZIP entry: $path" }
            $stream = $entry.Open()
            try { $actual = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)) }
            finally { $stream.Dispose() }
            if ($sha[$path] -ne $actual) { throw "ZIP digest mismatch: $path" }
        }
    } finally { $zip.Dispose() }
    $manifest = [ordered] @{
        version = $version
        sourceCommit = $head
        upgradeBaseline = $UpgradeBaseline.IsPresent
        node = $nodeVersion
        npm = $npmVersion
        composer = $composerVersion
        archive = 'blockova.zip'
        bytes = (Get-Item -LiteralPath $workZip).Length
        sha256 = (Get-FileHash -LiteralPath $workZip -Algorithm SHA256).Hash
        fileCount = $paths.Length
        files = $sha
    }
    $manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $manifestPath -Encoding utf8
    Move-Item -LiteralPath $workZip -Destination $zipPath
    Write-Host "Verified archive $zipPath ($($manifest.bytes) bytes, $($manifest.fileCount) files). SHA-256 $($manifest.sha256)."
} finally {
    [Environment]::SetEnvironmentVariable('Path', $previousPath, 'Process')
    if ($linkedModules) { [IO.Directory]::Delete($linkedModules) }
    $resolvedWork = (Resolve-Path -LiteralPath $work).Path
    if ($resolvedWork -ne $work -or (Split-Path -Leaf $resolvedWork) -notmatch '^blockova-pack-[a-f0-9]{32}$') {
        throw 'Package cleanup target does not match the owned temporary directory.'
    }
    Remove-Item -LiteralPath $resolvedWork -Recurse -Force
}
