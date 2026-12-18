<?php
declare(strict_types=1);

/* /sitemap.xml for search engines (the root .htaccess sends it here). */

route('GET', '/sitemap.xml', function () {
    $urls = [];
    $add = function (string $path, ?string $modified = null, string $freq = 'weekly', string $priority = '0.5') use (&$urls) {
        $urls[] = ['loc' => app_url($path), 'lastmod' => $modified, 'freq' => $freq, 'priority' => $priority];
    };

    $add('/', null, 'daily', '1.0');
    $add('/books/', null, 'daily', '0.9');
    $add('/blog/', null, 'weekly', '0.7');
    foreach (['about-the-author', 'contact', 'privacy-policy', 'terms-of-service', 'shipping-info', 'returns'] as $page) {
        $add("/$page/", null, 'monthly', '0.3');
    }
    foreach (all('SELECT id FROM `Category` ORDER BY name') as $c) {
        $add('/books/?category=' . rawurlencode($c['id']), null, 'weekly', '0.6');
    }
    foreach (all('SELECT slug, updatedAt FROM `Book` WHERE published = 1 ORDER BY createdAt DESC') as $b) {
        $add('/books/' . rawurlencode($b['slug']) . '/', $b['updatedAt'], 'weekly', '0.8');
    }
    foreach (all('SELECT slug, updatedAt FROM `BlogPost` WHERE published = 1 ORDER BY createdAt DESC') as $p) {
        $add('/blog/' . rawurlencode($p['slug']) . '/', $p['updatedAt'], 'monthly', '0.6');
    }

    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo '<?xml version="1.0" encoding="UTF-8"?>', "\n", '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', "\n";
    foreach ($urls as $u) {
        echo '  <url><loc>', htmlspecialchars($u['loc'], ENT_XML1), '</loc>';
        if ($u['lastmod']) echo '<lastmod>', htmlspecialchars((string) $u['lastmod'], ENT_XML1), '</lastmod>';
        echo '<changefreq>', $u['freq'], '</changefreq><priority>', $u['priority'], '</priority></url>', "\n";
    }
    echo '</urlset>', "\n";
    exit;
});
