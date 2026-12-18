<?php
declare(strict_types=1);

/* Books, categories, blog and public store settings: read-only for shoppers. */

route('GET', '/books', function () {
    $page = max(1, (int) (query('page') ?: 1));
    $limit = min(100, max(1, (int) (query('limit') ?: 12)));

    $where = ['b.published = 1'];
    $params = [];
    if (($search = query('search')) !== '') {
        // MariaDB compares case-insensitively, like the old "insensitive" search.
        $where[] = '(b.title LIKE ? OR b.author LIKE ?)';
        $like = '%' . addcslashes($search, '%_\\') . '%';
        array_push($params, $like, $like);
    }
    if (($category = query('category')) !== '') { $where[] = 'b.categoryId = ?'; $params[] = $category; }
    $format = query('format');
    if ($format === 'softcopy') $where[] = "EXISTS (SELECT 1 FROM `BookVariant` v WHERE v.bookId = b.id AND v.format = 'SOFTCOPY')";
    if ($format === 'printed') $where[] = "EXISTS (SELECT 1 FROM `BookVariant` v WHERE v.bookId = b.id AND v.format = 'HARDCOPY')";
    if (query('featured') === 'true') $where[] = 'b.featured = 1';
    if (query('audio') === '1') $where[] = 'EXISTS (SELECT 1 FROM `BookAudioLink` a WHERE a.bookId = b.id)';

    $order = match (query('sort', 'newest')) {
        'oldest' => 'b.createdAt ASC',
        'featured' => 'b.featuredAt IS NULL, b.featuredAt DESC, b.createdAt DESC',
        default => 'b.createdAt DESC',
    };
    $whereSql = implode(' AND ', $where);

    $total = (int) scalar("SELECT COUNT(*) FROM `Book` b WHERE $whereSql", $params);
    $books = all("SELECT b.* FROM `Book` b WHERE $whereSql ORDER BY $order LIMIT $limit OFFSET " . (($page - 1) * $limit), $params);

    ok(['books' => with_book_relations($books, true), 'total' => $total, 'page' => $page, 'pages' => (int) ceil($total / $limit)]);
});

route('GET', '/books/{slug}', function (array $p) {
    $book = one('SELECT * FROM `Book` WHERE slug = ?', [$p['slug']]);
    if (!$book) err('Book not found', 404);

    $book = with_book_relations([$book])[0];
    $book['audioLinks'] = all('SELECT id, platform, label, url FROM `BookAudioLink` WHERE bookId = ? ORDER BY sortOrder ASC', [$book['id']]);
    // Reviewer accounts are not exposed: only the name.
    $reviews = all('SELECT r.*, u.name AS userName FROM `Review` r JOIN `User` u ON u.id = r.userId WHERE r.bookId = ? ORDER BY r.createdAt DESC', [$book['id']]);
    $book['reviews'] = array_map(function ($r) {
        $r['user'] = ['name' => $r['userName']];
        unset($r['userName']);
        return $r;
    }, $reviews);

    ok($book);
});

route('GET', '/categories', function () {
    $rows = all('SELECT c.*, (SELECT COUNT(*) FROM `Book` b WHERE b.categoryId = c.id) AS bookCount FROM `Category` c ORDER BY c.sortOrder ASC, c.name ASC');
    ok(array_map(function ($c) {
        $c['_count'] = ['books' => (int) $c['bookCount']];
        unset($c['bookCount']);
        return $c;
    }, $rows));
});

route('POST', '/categories', function () {
    if ((current_user()['role'] ?? '') !== 'ADMIN') err('Unauthorized', 401);
    $b = body();
    $name = str_field($b, 'name');
    $slug = str_field($b, 'slug');
    if ($name === '') err('Name is required');
    if ($slug === '') err('Slug is required');
    $icon = str_field($b, 'icon');
    if (mb_strlen($icon) > 60) err('Icon must be 60 characters or fewer');
    if (scalar('SELECT 1 FROM `Category` WHERE name = ? OR slug = ?', [$name, $slug])) err('A category with this name or slug already exists', 409);

    $id = insert('Category', [
        'name' => $name,
        'slug' => $slug,
        'description' => str_field($b, 'description'),
        'imageUrl' => str_field($b, 'imageUrl'),
        'icon' => $icon,
    ]);
    ok(one('SELECT * FROM `Category` WHERE id = ?', [$id]), 201);
});

// Public, read-only. Posts are created and edited through the admin blog routes.
route('GET', '/blog', function () {
    ok(all('SELECT * FROM `BlogPost` WHERE published = 1 ORDER BY createdAt DESC'));
});

route('GET', '/blog/{slug}', function (array $p) {
    $post = one('SELECT * FROM `BlogPost` WHERE slug = ?', [$p['slug']]);
    if (!$post) err('Post not found', 404);
    ok($post);
});

/** Public: exchange rate the shop front uses. No secrets. */
route('GET', '/store-settings', function () {
    ok(['usdRate' => usd_rate()]);
});
