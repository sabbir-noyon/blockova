# Run from PowerShell 7 with existing PHP, MySQL, Node, WP-CLI and Chrome binaries.
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $EvidenceDirectory,
    [Parameter(Mandatory)] [string] $Php,
    [Parameter(Mandatory)] [string] $MySqlBin,
    [Parameter(Mandatory)] [string] $Node,
    [Parameter(Mandatory)] [string] $Chrome,
    [ValidateSet('6.8.13', '7.2')] [string[]] $WordPressVersions = @('6.8.13', '7.2'),
    [string] $ReleaseArchive,
    [string] $UpgradeFromArchive,
    [switch] $NativeUploadOnly
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$evidence = (Resolve-Path -LiteralPath $EvidenceDirectory).Path
$comparison = [StringComparison]::OrdinalIgnoreCase
if ($evidence.Equals($repo, $comparison) -or $evidence.StartsWith($repo + [IO.Path]::DirectorySeparatorChar, $comparison)) {
    throw 'Use an evidence directory outside the plugin source tree.'
}
if ((Get-Item -LiteralPath $evidence).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw 'Use an evidence directory that is not a link.'
}
$Php = (Resolve-Path -LiteralPath $Php).Path
$MySqlBin = (Resolve-Path -LiteralPath $MySqlBin).Path
$Node = (Resolve-Path -LiteralPath $Node).Path
$Chrome = (Resolve-Path -LiteralPath $Chrome).Path
$wpCli = (Resolve-Path -LiteralPath (Join-Path $evidence 'wp-cli-2.12.0.phar')).Path
$runner = (Resolve-Path -LiteralPath (Join-Path $repo 'node_modules/@playwright/test/cli.js')).Path
if (!$ReleaseArchive -and !(Test-Path -LiteralPath (Join-Path $repo 'build/blocks-manifest.php') -PathType Leaf)) {
    throw 'Build the plugin before running WordPress verification.'
}

function Get-LoopbackPort {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    try { $listener.LocalEndpoint.Port } finally { $listener.Stop() }
}

function Assert-Exit([string] $Label) {
    $code = $LASTEXITCODE
    Write-Host "$Label exit=$code"
    if ($code -ne 0) { throw "$Label failed with exit $code" }
}

function Read-ReleasePackage([string] $Path, [bool] $Baseline) {
    $file = Get-Item -LiteralPath (Resolve-Path -LiteralPath $Path).Path
    if ($file.PSIsContainer -or $file.Name -cne 'blockova.zip') { throw 'Select an exact blockova.zip package.' }
    $manifest = Get-Content -LiteralPath (Join-Path $file.Directory.FullName 'blockova-manifest.json') -Raw | ConvertFrom-Json -AsHashtable
    if ($manifest.version -notmatch '^[0-9]+\.[0-9]+\.[0-9]+(?:[-+].+)?$' -or
        $manifest.archive -cne $file.Name -or $manifest.bytes -ne $file.Length -or $manifest.upgradeBaseline -ne $Baseline -or
        $manifest.sha256 -cne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
        throw 'The release package does not match the accompanying manifest.'
    }
    if ($Baseline -and $manifest.sourceCommit -cne 'de4c9713b9d3716697ed69e8a8cf2807c85b07d6') {
        throw 'The upgrade package is not from the accepted G5 source commit.'
    }
    $zip = [IO.Compression.ZipFile]::OpenRead($file.FullName)
    try {
        if ($manifest.fileCount -ne $zip.Entries.Count -or $manifest.files.Count -ne $zip.Entries.Count) {
            throw 'Package file count does not match its manifest.'
        }
        $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        foreach ($entry in $zip.Entries) {
            if ($entry.FullName -cnotmatch '^blockova/(?<path>[a-zA-Z0-9_.-]+(?:/[a-zA-Z0-9_.-]+)*)$') {
                throw "Unexpected archive path: $($entry.FullName)"
            }
            $entryPath = $Matches.path
            if ($entryPath -match '(?:^|/)\.{1,2}(?:/|$)' -or !$seen.Add($entryPath) -or !$manifest.files.Contains($entryPath)) {
                throw "Unsafe, duplicated or unexpected archive path: $($entry.FullName)"
            }
            $stream = $entry.Open()
            try { $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)) }
            finally { $stream.Dispose() }
            if ($hash -cne $manifest.files[$entryPath]) { throw "Archive entry digest mismatch: $entryPath" }
        }
    } finally { $zip.Dispose() }
    Write-Host "Verified ZIP: $($file.FullName), source=$($manifest.sourceCommit), SHA-256=$($manifest.sha256)"
    return @{ path = $file.FullName; manifest = $manifest }
}

function Assert-InstalledPackage([hashtable] $Package) {
    $files = @(Get-ChildItem -LiteralPath $plugin -Recurse -File -Force)
    if ($files.Count -ne $Package.manifest.fileCount) { throw 'Installed package file count mismatch.' }
    foreach ($file in $files) {
        $path = [IO.Path]::GetRelativePath($plugin, $file.FullName).Replace('\', '/')
        $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
        if ($Package.manifest.files[$path] -cne $hash) { throw "Installed package file digest mismatch: $path" }
    }
    $details = & $Php @wpArgs plugin get blockova --format=json
    Assert-Exit 'Read WordPress plugin metadata'
    $details = ($details -join "`n") | ConvertFrom-Json
    if ($details.title -cne 'Blockova' -or $details.version -cne $Package.manifest.version -or $details.status -cne 'active') {
        throw 'WordPress plugin name, version or activation does not match the package.'
    }
    Write-Host "Installed $($files.Count) files and WordPress metadata match the manifest. Version $($details.version)."
}

function Get-ReleaseSiteState([int[]] $PostIds = @()) {
    $state = [ordered] @{}
    foreach ($key in @('show_on_front', 'page_on_front', 'page_for_posts', 'stylesheet', 'template', 'permalink_structure', 'blogname', 'blogdescription')) {
        $state[$key] = (& $Php @wpArgs option get $key) -join "`n"
        Assert-Exit "Read site option $key"
    }
    $state.themeMods = (& $Php @wpArgs eval 'echo wp_json_encode( get_theme_mods() );') -join "`n"
    Assert-Exit 'Read active theme settings'
    $state.postIds = (& $Php @wpArgs post list --post_type=any --post_status=any --orderby=ID --order=ASC --format=ids) -join "`n"
    Assert-Exit 'Read normal site post inventory'
    foreach ($postId in $PostIds) {
        $post = (& $Php @wpArgs post get $postId '--fields=ID,post_status,post_type,post_title,post_content' --format=json) -join "`n"
        Assert-Exit "Read release fixture $postId"
        $state["post-$postId"] = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($post)))
    }
    return ($state | ConvertTo-Json -Compress)
}

function Start-LoggedProcess([string] $Executable, [string[]] $Arguments, [string] $Name) {
    $quotedArguments = $Arguments | ForEach-Object { '"{0}"' -f $_ }
    Start-Process -FilePath $Executable -ArgumentList $quotedArguments -WorkingDirectory $runDirectory -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $runDirectory "$Name.stdout.log") `
        -RedirectStandardError (Join-Path $runDirectory "$Name.stderr.log")
}

function Start-IsolatedHttpServer {
    $router = Join-Path $state 'router.php'
    $routerCode = @'
<?php
$root = $_SERVER['DOCUMENT_ROOT'];
$requested = realpath( $root . parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ) );
if ( $requested && str_starts_with( wp_test_path( $requested ), wp_test_path( $root ) . '/' ) && is_file( $requested ) ) {
    return false;
}
if ( preg_match( '#/$#', parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ) ) && $requested && str_starts_with( wp_test_path( $requested ), wp_test_path( $root ) . '/' ) && is_file( $requested . '/index.php' ) ) {
    return false;
}
require $root . '/index.php';

function wp_test_path( $path ) {
    return str_replace( '\\', '/', $path );
}
'@
    [IO.File]::WriteAllText($router, $routerCode)
    $serverFlags = $phpFlags
    if ($NativeUploadOnly) {
        # Keep expected offline update warnings in the server log so native redirects can send headers.
        $serverFlags += @('-d', 'display_errors=0', '-d', 'log_errors=1')
    }
    return Start-LoggedProcess $Php ($serverFlags + @('-S', "127.0.0.1:$httpPort", '-t', $core, $router)) 'php-server'
}

function Wait-IsolatedHttpServer([Diagnostics.Process] $Process) {
    $landingResponse = $null
    for ($attempt = 0; $attempt -lt 30 -and !$landingResponse; $attempt++) {
        try { $landingResponse = Invoke-WebRequest -Uri $siteUrl -TimeoutSec 4 } catch {
            if ($Process.HasExited) { throw 'Isolated PHP HTTP server exited.' }
            Start-Sleep -Milliseconds 300
        }
    }
    if ($Process.HasExited -or !$landingResponse -or $landingResponse.StatusCode -ne 200 -or
        !$landingResponse.Content.Contains('Blockova verification')) {
        throw 'The owned WordPress homepage did not respond with the expected site title.'
    }
}

if ($UpgradeFromArchive -and !$ReleaseArchive) { throw 'Specify -ReleaseArchive when qualifying an upgrade.' }
if ($NativeUploadOnly -and (!$ReleaseArchive -or $UpgradeFromArchive)) {
    throw '-NativeUploadOnly requires one candidate archive and no upgrade archive.'
}
$releasePackage = if ($ReleaseArchive) { Read-ReleasePackage $ReleaseArchive $false }
$baselinePackage = if ($UpgradeFromArchive) { Read-ReleasePackage $UpgradeFromArchive $true }
if ($baselinePackage -and $baselinePackage.manifest.sha256 -ceq $releasePackage.manifest.sha256) {
    throw 'The baseline and candidate packages must be distinct.'
}

$hashes = @{
    '6.8.13' = '856D17F58B34F1A4446B5B9EFF7BF22160B9D602B1BD7E5BB4EDC68C269DD06D'
    '7.2' = '1C2CC8B25BF47AEDC0BF5EFCDD3188280CADAB326EF40F2F90F84940517889A7'
}
$phpFlags = @('-n', '-d', "extension_dir=$(Join-Path (Split-Path -Parent $Php) 'ext')", '-d', 'extension=mysqli', '-d', 'extension=mbstring', '-d', 'extension=openssl')
& $Php @phpFlags --version
Assert-Exit 'PHP version'
& $Node --version
Assert-Exit 'Node version'
& $Php @phpFlags $wpCli --version
Assert-Exit 'WP-CLI version'

foreach ($version in $WordPressVersions) {
    $archive = Join-Path $evidence "wordpress-$version.zip"
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash -ne $hashes[$version]) {
        throw "WordPress $version archive does not match the qualified digest."
    }
    $runDirectory = Join-Path $evidence "wp-$version-$([Guid]::NewGuid().ToString('N'))"
    if (Test-Path -LiteralPath $runDirectory) { throw 'Refusing to reuse a run directory.' }
    [void] [IO.Directory]::CreateDirectory($runDirectory)
    $state = Join-Path $runDirectory 'runtime'
    [void] [IO.Directory]::CreateDirectory($state)
    Write-Host "WordPress $version evidence: $runDirectory"
    $core = Join-Path $state 'wordpress'
    $database = Join-Path $state 'mysql'
    $initSql = Join-Path $state 'mysql-init.sql'
    $databasePort = Get-LoopbackPort
    $httpPort = Get-LoopbackPort
    $siteUrl = "http://127.0.0.1:$httpPort"
    $dbPassword = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
    $editorPassword = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
    $rolePassword = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
    $mysql = $null
    $server = $null
    $environmentKeys = @('MYSQL_PWD', 'BLOCKOVA_TEST_ALLOW_FIXTURES', 'BLOCKOVA_E2E_DB_PASSWORD', 'BLOCKOVA_E2E_DB_PORT', 'BLOCKOVA_E2E_ADMIN_PASSWORD', 'BLOCKOVA_E2E_ROLE_PASSWORD', 'BLOCKOVA_E2E_WELCOME_NOTICE',
        'BLOCKOVA_E2E_URL', 'BLOCKOVA_E2E_CHROME', 'BLOCKOVA_E2E_OUTPUT', 'BLOCKOVA_E2E_POST_ID', 'BLOCKOVA_E2E_EDITORIAL', 'BLOCKOVA_E2E_NESTED', 'BLOCKOVA_E2E_LEGACY', 'BLOCKOVA_E2E_RESOURCE')
    $previousEnvironment = @{}
    foreach ($key in $environmentKeys) { $previousEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }

    try {
        [IO.Compression.ZipFile]::ExtractToDirectory($archive, $state)
        [void] [IO.Directory]::CreateDirectory($database)
        $mysqlServerExe = Join-Path $MySqlBin 'mysqld.exe'
        $mysqlClientExe = Join-Path $MySqlBin 'mysql.exe'
        $mysqlAdminExe = Join-Path $MySqlBin 'mysqladmin.exe'
        $initialize = Start-LoggedProcess $mysqlServerExe @('--no-defaults', "--datadir=$database", '--initialize-insecure',
            "--log-error=$(Join-Path $runDirectory 'mysql-initialize.log')") 'mysql-initialize'
        $initialize.WaitForExit()
        Write-Host "MySQL initialization exit=$($initialize.ExitCode)"
        if ($initialize.ExitCode -ne 0) { throw 'Isolated MySQL initialization failed.' }
        [IO.File]::WriteAllText($initSql, "ALTER USER 'root'@'localhost' IDENTIFIED BY '$dbPassword';`nCREATE DATABASE blockova_test;`n")
        $mysql = Start-LoggedProcess $mysqlServerExe @('--no-defaults', "--datadir=$database", '--bind-address=127.0.0.1',
            "--port=$databasePort", '--mysqlx=OFF', '--skip-log-bin', '--innodb-flush-log-at-trx-commit=2',
            "--init-file=$initSql", "--log-error=$(Join-Path $runDirectory 'mysql.log')") 'mysql'
        $env:MYSQL_PWD = $dbPassword
        $client = @('--no-defaults', '--host=127.0.0.1', "--port=$databasePort", '--user=root', '--connect-timeout=2')
        $ready = $false
        for ($attempt = 0; $attempt -lt 50; $attempt++) {
            if ($mysql.HasExited) { throw 'Isolated MySQL stopped before readiness.' }
            & $mysqlClientExe @client --database=blockova_test '--execute=SELECT 1' 2>$null | Out-Null
            if ($LASTEXITCODE -eq 0) { $ready = $true; break }
            Start-Sleep -Milliseconds 600
        }
        if (!$ready) { throw 'MySQL authentication and private schema readiness failed.' }
        & $mysqlClientExe @client --database=blockova_test '--execute=SELECT VERSION()'
        Assert-Exit 'Isolated MySQL version'
        Remove-Item -LiteralPath $initSql
        $env:BLOCKOVA_E2E_DB_PASSWORD = $dbPassword
        $env:BLOCKOVA_E2E_DB_PORT = "$databasePort"
        $env:BLOCKOVA_E2E_URL = $siteUrl
        $env:BLOCKOVA_E2E_CHROME = $Chrome
        $env:BLOCKOVA_E2E_OUTPUT = Join-Path $runDirectory 'browser'
        $env:BLOCKOVA_E2E_ADMIN_PASSWORD = $editorPassword
        $env:BLOCKOVA_E2E_ROLE_PASSWORD = $rolePassword
        $config = @'
<?php
define( 'DB_NAME', 'blockova_test' );
define( 'DB_USER', 'root' );
define( 'DB_PASSWORD', getenv( 'BLOCKOVA_E2E_DB_PASSWORD' ) );
define( 'DB_HOST', '127.0.0.1:' . getenv( 'BLOCKOVA_E2E_DB_PORT' ) );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'WP_ENVIRONMENT_TYPE', 'local' );
define( 'DISALLOW_FILE_MODS', true );
define( 'WP_HTTP_BLOCK_EXTERNAL', true );
define( 'DISABLE_WP_CRON', true );
$table_prefix = 'wp_';
require_once __DIR__ . '/wp-settings.php';
'@
        if ($NativeUploadOnly) {
            $config = $config.Replace("define( 'DISALLOW_FILE_MODS', true );", "define( 'FS_METHOD', 'direct' );")
        }
        [IO.File]::WriteAllText((Join-Path $core 'wp-config.php'), $config)
        $wpArgs = @($phpFlags) + @($wpCli, "--path=$core", "--url=$siteUrl")
        & $Php @wpArgs core install '--title=Blockova verification' '--admin_user=blockova_test' "--admin_password=$editorPassword" '--admin_email=blockova@example.invalid' --skip-email 2>$null
        Assert-Exit 'WordPress core install'
        & $Php @wpArgs user meta update blockova_test default_password_nag 1
        Assert-Exit 'Enable native password notice for disposable Welcome check'
        $env:BLOCKOVA_E2E_WELCOME_NOTICE = '1'
        foreach ($role in @('contributor', 'subscriber')) {
            & $Php @wpArgs user create "blockova_$role" "$role@example.invalid" "--role=$role" "--user_pass=$rolePassword" --porcelain
            Assert-Exit "Create disposable $role"
        }
        & $Php @wpArgs core version
        Assert-Exit 'Installed WordPress core version'
        $samplePosts = & $Php @wpArgs post list '--post_type=post' '--post_status=publish' '--field=ID'
        Assert-Exit 'List default posts in fresh test site'
        foreach ($samplePost in $samplePosts) {
            if ($samplePost -notmatch '^[1-9][0-9]*$') { throw 'Unexpected default post ID.' }
            & $Php @wpArgs post update $samplePost '--post_status=trash'
            Assert-Exit 'Clear default sample post'
        }
        & $Php @wpArgs option update permalink_structure '/%postname%/'
        Assert-Exit 'Set test permalinks'
        $muPlugins = Join-Path $core 'wp-content/mu-plugins'
        [void] [IO.Directory]::CreateDirectory($muPlugins)
        Copy-Item -LiteralPath (Join-Path $repo 'tests/php/fixtures/editorial-types.php') -Destination $muPlugins
        if ($NativeUploadOnly) {
            $offlineUpdates = @'
<?php
// Core update lookups are absent from the isolated upload test.
add_filter(
    'pre_http_request',
    static function ( $result, $args, $url ) {
        if ( 'api.wordpress.org' !== wp_parse_url( $url, PHP_URL_HOST ) ||
            '/plugins/update-check/1.1/' !== wp_parse_url( $url, PHP_URL_PATH ) ) {
            return $result;
        }
        return array(
            'headers'  => array(),
            'body'     => '{"plugins":{},"no_update":{},"translations":[]}',
            'response' => array( 'code' => 200, 'message' => 'OK' ),
            'cookies'  => array(),
            'filename' => null,
        );
    },
    10,
    3
);
'@
            [IO.File]::WriteAllText((Join-Path $muPlugins 'offline-update-fixture.php'), $offlineUpdates)
        }
        $plugin = Join-Path $core 'wp-content/plugins/blockova'
        if ($releasePackage) {
            if (Test-Path -LiteralPath $plugin) { throw 'Blockova directory exists before clean installation.' }
            & $Php @wpArgs plugin is-installed blockova
            if ($LASTEXITCODE -ne 1) { throw 'Expected Blockova to be absent before installation.' }
            if ($NativeUploadOnly) {
                & $Php @wpArgs theme mod set blockova_fixture_release_layout preserved
                Assert-Exit 'Prepare an existing theme setting for the upload comparison'
                & $Php @wpArgs eval 'wp_get_custom_css_post();'
                Assert-Exit 'Prime the native custom-CSS lookup cache before opening administration'
            }
            $initialState = Get-ReleaseSiteState
            $initialPackage = if ($baselinePackage) { $baselinePackage } else { $releasePackage }
            if ($NativeUploadOnly) {
                $server = Start-IsolatedHttpServer
                Wait-IsolatedHttpServer $server
                & $Node (Join-Path $repo 'tests/release/upload-plugin.cjs') $initialPackage.path $env:BLOCKOVA_E2E_OUTPUT 2>&1 |
                    Tee-Object -FilePath (Join-Path $runDirectory 'playwright-upload.log')
                Assert-Exit 'Native administration upload and activation of the exact ZIP'
            } else {
                & $Php @wpArgs plugin install $initialPackage.path --activate
                Assert-Exit 'WordPress clean installation and activation of the exact ZIP'
            }
            Assert-InstalledPackage $initialPackage
            $installedState = Get-ReleaseSiteState
            if ($initialState -cne $installedState) {
                $before = ConvertFrom-Json $initialState -AsHashtable
                $after = ConvertFrom-Json $installedState -AsHashtable
                $changed = $before.Keys | Where-Object { $before[$_] -cne $after[$_] }
                Write-Host "Changed site state keys: $($changed -join ', ')"
                throw 'Plugin installation altered existing site content or settings.'
            }
            Write-Host 'Activation preserved existing site content, theme and front-page configuration.'
        } else {
            [void] [IO.Directory]::CreateDirectory($plugin)
            foreach ($entry in @('blockova.php', 'includes', 'assets', 'build', 'vendor')) {
                $source = Join-Path $repo $entry
                if (Test-Path -LiteralPath $source -PathType Container) {
                    & robocopy.exe $source (Join-Path $plugin $entry) /E /MT:8 /R:1 /W:1 /NP /NFL /NDL /NJH /NJS | Out-Null
                    if ($LASTEXITCODE -ge 8) { throw "Could not copy the $entry runtime files." }
                } elseif (Test-Path -LiteralPath $source -PathType Leaf) {
                    Copy-Item -LiteralPath $source -Destination $plugin
                }
            }
            & $Php @wpArgs plugin activate blockova
            Assert-Exit 'Blockova activation'
        }
        $active = & $Php @wpArgs plugin list --status=active --field=name
        Assert-Exit 'Core-only plugin inventory'
        if (($active -join '') -ne 'blockova') { throw 'Unexpected active plugins in disposable site.' }
        $activeTheme = & $Php @wpArgs theme list --status=active --field=name
        Assert-Exit 'Active theme inventory'
        Write-Host "Active theme: $activeTheme"
        if ($NativeUploadOnly) {
            $registered = & $Php @wpArgs eval 'echo implode( "\n", array_filter( array_keys( WP_Block_Type_Registry::get_instance()->get_all_registered() ), static fn ( $name ) => str_starts_with( $name, "blockova/" ) ) );'
            Assert-Exit 'CLI inventory after native upload'
            $expectedBlocks = @('accordion', 'accordion-item', 'content-collection', 'query-grid', 'resource-library', 'tab-item', 'tabs')
            $difference = Compare-Object ($expectedBlocks | ForEach-Object { "blockova/$_" }) $registered
            if ($difference) { throw 'Unexpected native upload block registrations.' }
            Write-Host 'All seven expected Blockova registrations confirmed after native upload.'
            continue
        }
        $env:BLOCKOVA_TEST_ALLOW_FIXTURES = '1'
        try {
            & $Php @wpArgs eval-file (Join-Path $repo 'tests/php/integration.php')
            Assert-Exit 'WordPress PHP integration'
            & $Php @wpArgs eval-file (Join-Path $repo 'tests/php/g2-rest.php')
            Assert-Exit 'WordPress public endpoint integration'
            & $Php @wpArgs eval-file (Join-Path $repo 'tests/php/nested-integration.php')
            Assert-Exit 'WordPress nested registration integration'
            & $Php @wpArgs eval-file (Join-Path $repo 'tests/php/resource-integration.php')
            Assert-Exit 'WordPress resource module and SSR integration'
            $nested = & $Php @wpArgs eval-file (Join-Path $repo 'tests/php/fixtures/prepare-nested.php')
            Assert-Exit 'Seed nested editor and Site Editor fixtures'
            $env:BLOCKOVA_E2E_NESTED = $nested -join ''
            if (!(ConvertFrom-Json $env:BLOCKOVA_E2E_NESTED).page) { throw 'Nested fixture page is missing.' }
            $legacy = & $Php @wpArgs post create (Join-Path $repo 'tests/fixtures/tabs-pre-release.html') --post_type=page --post_status=draft '--post_title=Historical tabs migration' --post_author=1 --porcelain
            Assert-Exit 'Seed historical-format nested fixture'
            if (($legacy -join '') -notmatch '^[1-9][0-9]*$') { throw 'Historical fixture page is missing.' }
            $env:BLOCKOVA_E2E_LEGACY = $legacy -join ''
            $editorial = & $Php @wpArgs eval-file (Join-Path $repo 'tests/php/fixtures/prepare-editorial.php')
            Assert-Exit 'Seed editorial browser fixtures'
            $env:BLOCKOVA_E2E_EDITORIAL = $editorial -join ''
            if (!(ConvertFrom-Json $env:BLOCKOVA_E2E_EDITORIAL).page) { throw 'Editorial fixture page is missing.' }
            $resource = & $Php @wpArgs eval-file (Join-Path $repo 'tests/php/fixtures/prepare-resource.php')
            Assert-Exit 'Seed Resource Library browser fixtures'
            $env:BLOCKOVA_E2E_RESOURCE = $resource -join ''
            if (!(ConvertFrom-Json $env:BLOCKOVA_E2E_RESOURCE).page) { throw 'Resource fixture page is missing.' }
        } finally {
            [Environment]::SetEnvironmentVariable('BLOCKOVA_TEST_ALLOW_FIXTURES', $previousEnvironment['BLOCKOVA_TEST_ALLOW_FIXTURES'], 'Process')
        }
        $pageId = & $Php @wpArgs post create '--post_type=page' '--post_status=draft' '--post_title=Query Grid verification' `
            '--post_content=<!-- wp:paragraph --><p>Query Grid verification page.</p><!-- /wp:paragraph -->' '--post_author=1' --porcelain
        Assert-Exit 'Create editor page'
        if (($pageId -join '') -notmatch '^[1-9][0-9]*$') { throw 'Missing editor page ID.' }
        $env:BLOCKOVA_E2E_POST_ID = $pageId -join ''
        $server = Start-IsolatedHttpServer
        Wait-IsolatedHttpServer $server
        if (!$baselinePackage) {
            Push-Location -LiteralPath $repo
            try {
                & $Node $runner test --grep-invert 'reactivated nested content|classic theme editing' 2>&1 | Tee-Object -FilePath (Join-Path $runDirectory 'playwright.log')
                Assert-Exit "WordPress $version Playwright"
            } finally { Pop-Location }
        }
        $nestedPage = (ConvertFrom-Json $env:BLOCKOVA_E2E_NESTED).page
        if ($baselinePackage) {
            $editorialPage = (ConvertFrom-Json $env:BLOCKOVA_E2E_EDITORIAL).page
            & $Php @wpArgs theme mod set blockova_fixture_release_layout preserved
            Assert-Exit 'Set existing theme customization fixture'
            $resourcePage = (ConvertFrom-Json $env:BLOCKOVA_E2E_RESOURCE).page
            $upgradeCases = [ordered] @{
                query = [int] $pageId
                collection = [int] $editorialPage
                nested = [int] $nestedPage
                resource = [int] $resourcePage
                legacy = [int] $legacy
            }
            if (@($upgradeCases.Values | Where-Object { $_ -le 0 }).Count -gt 0) { throw 'Upgrade fixture IDs are invalid.' }
            $upgradeEvidence = Join-Path $runDirectory 'browser-upgrade'
            [void] [IO.Directory]::CreateDirectory($upgradeEvidence)
            $casesPath = Join-Path $upgradeEvidence 'pages.json'
            $upgradeCases | ConvertTo-Json | Set-Content -LiteralPath $casesPath -Encoding utf8
            $upgradeRunner = Join-Path $repo 'tests/release/reopen-upgrade.cjs'
            & $Node $upgradeRunner $casesPath --prepare 2>&1 | Tee-Object -FilePath (Join-Path $runDirectory 'playwright-baseline-fixtures.log')
            Assert-Exit "WordPress $version author fixtures on the accepted G5 build"
            $snapshot = Get-ReleaseSiteState @($upgradeCases.Values)
            & $Php @wpArgs plugin install $releasePackage.path --force --activate
            Assert-Exit 'WordPress replacement of the accepted G5 ZIP by the exact candidate ZIP'
            Assert-InstalledPackage $releasePackage
            if ($snapshot -cne (Get-ReleaseSiteState @($upgradeCases.Values))) {
                throw 'Upgrade altered saved block content, theme customization or site settings.'
            }
            Write-Host 'Upgrade preserved five saved fixtures, the theme settings and site content inventory.'
            & $Node $upgradeRunner $casesPath 2>&1 | Tee-Object -FilePath (Join-Path $runDirectory 'playwright-upgrade.log')
            Assert-Exit "WordPress $version upgrade editor and frontend persistence"
            $postUpgrade = Get-ReleaseSiteState @($upgradeCases.Values)
            [ordered] @{ before = (ConvertFrom-Json $snapshot); afterNativeResave = (ConvertFrom-Json $postUpgrade) } |
                ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $upgradeEvidence 'state-digests.json') -Encoding utf8
        }
        $nestedLink = "$siteUrl/?page_id=$nestedPage"
        $savedNested = (& $Php @wpArgs post get $nestedPage --field=post_content) -join "`n"
        Assert-Exit 'Read saved nested content before deactivation'
        & $Php @wpArgs plugin deactivate blockova
        Assert-Exit 'Deactivate only the disposable Blockova runtime'
        try {
            $inactive = Invoke-WebRequest -Uri $nestedLink -TimeoutSec 20
            if ($inactive.StatusCode -ne 200 -or $inactive.Content -notmatch '<details\b' -or
                $inactive.Content -notmatch 'Accordion rich content survives\.' -or
                $inactive.Content -notmatch 'First panel content survives\.' -or
                $inactive.Content -notmatch 'Second panel content survives\.' -or
                $inactive.Content -match '/plugins/blockova/[^"'']+view\.js') {
                throw 'Nested saved content failed deactivation readability checks.'
            }
            Write-Host 'Deactivated nested content remains readable exit=0'
        } finally {
            & $Php @wpArgs plugin activate blockova
            Assert-Exit 'Reactivate only the disposable Blockova runtime'
        }
        $reactivatedNested = (& $Php @wpArgs post get $nestedPage --field=post_content) -join "`n"
        Assert-Exit 'Read saved nested content after reactivation'
        if ($savedNested -cne $reactivatedNested) { throw 'Saved nested content changed during deactivation.' }
        Push-Location -LiteralPath $repo
        try {
            $env:BLOCKOVA_E2E_OUTPUT = Join-Path $runDirectory 'browser-reactivation'
            & $Node $runner test --grep 'reactivated nested content' 2>&1 | Tee-Object -FilePath (Join-Path $runDirectory 'playwright-reactivation.log')
            Assert-Exit "WordPress $version Playwright reactivation"
        } finally { Pop-Location }
        $fixtureTheme = Join-Path $core 'wp-content/themes/blockova-classic-fixture'
        Copy-Item -Recurse -LiteralPath (Join-Path $repo 'tests/php/fixtures/classic-theme') -Destination $fixtureTheme
        & $Php @wpArgs theme activate blockova-classic-fixture
        Assert-Exit 'Activate disposable classic theme'
        $editorialPage = (ConvertFrom-Json $env:BLOCKOVA_E2E_EDITORIAL).page
        $classicWith = Invoke-WebRequest -Uri "$siteUrl/?page_id=$editorialPage" -TimeoutSec 20
        $classicWithout = Invoke-WebRequest -Uri "$siteUrl/" -TimeoutSec 20
        if ($classicWith.StatusCode -ne 200 -or $classicWithout.StatusCode -ne 200 -or
            $classicWith.Content -notmatch 'wp-block-blockova-query-grid' -or
            $classicWith.Content -notmatch 'wp-block-blockova-content-collection' -or
            $classicWith.Content -notmatch 'blockova-query-grid-view-style' -or
            $classicWith.Content -notmatch 'blockova-content-collection-view-style' -or
            $classicWith.Content -match '/plugins/blockova/[^"'']+index\.js' -or
            $classicWithout.Content -match 'blockova-(?:query-grid|content-collection)-view-style') {
            throw 'Classic-theme rendering or conditional asset verification failed.'
        }
        Write-Host 'Classic-theme rendering and conditional assets exit=0'
        $nestedClassic = Invoke-WebRequest -Uri $nestedLink -TimeoutSec 20
        if ($nestedClassic.StatusCode -ne 200 -or $nestedClassic.Content -notmatch 'wp-block-blockova-accordion-item' -or
            $nestedClassic.Content -notmatch 'wp-block-blockova-tab-item' -or
            $nestedClassic.Content -notmatch 'blockova-accordion-view-script' -or
            $nestedClassic.Content -notmatch 'blockova-tabs-view-script' -or
            $classicWithout.Content -match 'blockova-(?:accordion|tabs)-(?:view-script|view-style)') {
            throw 'Classic-theme nested rendering or scoped assets failed.'
        }
        Write-Host 'Classic-theme nested markup and assets exit=0'
        $classicResource = Invoke-WebRequest -Uri ((ConvertFrom-Json $env:BLOCKOVA_E2E_RESOURCE).url) -TimeoutSec 20
        if ($classicResource.StatusCode -ne 200 -or $classicResource.Content -notmatch 'Alder Handbook' -or
            $classicResource.Content -notmatch 'blockova-resource-library-view-script-module' -or
            $classicWithout.Content -match 'blockova-resource-library') {
            throw 'Classic-theme resource content or scoped assets failed.'
        }
        Write-Host 'Classic-theme resource SSR and assets exit=0'
        Push-Location -LiteralPath $repo
        try {
            & $Node $runner test --grep 'classic theme editing' --output (Join-Path $runDirectory 'browser-classic') 2>&1 | Tee-Object -FilePath (Join-Path $runDirectory 'playwright-classic.log')
            Assert-Exit "WordPress $version classic theme editing"
        } finally { Pop-Location }
    } finally {
        if ($server -and !$server.HasExited) { $server.Kill(); $server.WaitForExit() }
        if ($mysql -and !$mysql.HasExited) {
            & (Join-Path $MySqlBin 'mysqladmin.exe') @client shutdown 2>$null
            Write-Host "Owned MySQL shutdown exit=$LASTEXITCODE"
            if (!$mysql.WaitForExit(6000)) { $mysql.Kill(); $mysql.WaitForExit() }
        }
        foreach ($key in $environmentKeys) { [Environment]::SetEnvironmentVariable($key, $previousEnvironment[$key], 'Process') }
        foreach ($log in (Get-ChildItem -LiteralPath $runDirectory -Filter '*.log' -File)) {
            $logText = [IO.File]::ReadAllText($log.FullName)
            $redacted = $logText.Replace($dbPassword, '[redacted]').Replace($editorPassword, '[redacted]').Replace($rolePassword, '[redacted]')
            if ($redacted -ne $logText) { [IO.File]::WriteAllText($log.FullName, $redacted) }
        }
        $resolvedRuntime = (Resolve-Path -LiteralPath $state).Path
        if ($resolvedRuntime -ne $state -or !$resolvedRuntime.StartsWith($evidence + [IO.Path]::DirectorySeparatorChar, $comparison)) {
            throw 'Runtime cleanup target is outside the evidence directory.'
        }
        Remove-Item -LiteralPath $resolvedRuntime -Recurse -Force
        Write-Host 'Owned runtime removed. Command logs and browser evidence retained.'
    }
}
