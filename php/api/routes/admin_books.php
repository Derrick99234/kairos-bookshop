<?php
declare(strict_types=1);

/* Admin: books, homepage picks and categories. */

const BOOK_TAB_SQL = [
    'all' => '1 = 1',
    'attention' => 'b.published = 1 AND ' . MISSING_PDF_SQL,
    'live' => 'b.published = 1',
    'hidden' => 'b.published = 0',
];

/**
 * Books for the admin list.
 * ?tab=all|attention|live|hidden &search= &category= &format=soft|printed|audio &sort=newest|best|title &page=
 */
route('GET', '/admin/books', function () {
    require_admin();
    $tab = isset(BOOK_TAB_SQL[query('tab')]) ? query('tab') : 'all';
    [$page, $limit, $offset] = paging(20);

    $where = [BOOK_TAB_SQL[$tab]];
    $params = [];
    if (($search = query('search')) !== '') { $where[] = '(b.title LIKE ? OR b.author LIKE ?)'; array_push($params, like($search), like($search)); }
    if (($category = query('category')) !== '') { $where[] = 'b.categoryId = ?'; $params[] = $category; }
    $format = query('format');
    if ($format === 'soft') $where[] = "EXISTS (SELECT 1 FROM `BookVariant` v WHERE v.bookId = b.id AND v.format = 'SOFTCOPY')";
    if ($format === 'printed') $where[] = "EXISTS (SELECT 1 FROM `BookVariant` v WHERE v.bookId = b.id AND v.format = 'HARDCOPY')";
    if ($format === 'audio') $where[] = 'EXISTS (SELECT 1 FROM `BookAudioLink` a WHERE a.bookId = b.id)';
    $whereSql = implode(' AND ', $where);

    $order = match (query('sort')) {
        'best' => 'orderItemCount DESC',
        'title' => 'b.title ASC',
        default => 'b.createdAt DESC',
    };

    $books = all(
        "SELECT b.id, b.title, b.slug, b.imageUrl, b.published, b.featured, b.createdAt, b.categoryId,
                (SELECT COUNT(*) FROM `OrderItem` oi WHERE oi.bookId = b.id) AS orderItemCount,
                (SELECT COUNT(*) FROM `BookAudioLink` a WHERE a.bookId = b.id) AS audioLinkCount
           FROM `Book` b WHERE $whereSql ORDER BY $order LIMIT $limit OFFSET $offset",
        $params,
    );
    $ids = array_column($books, 'id');
    $variants = $ids ? group_by(all('SELECT bookId, format, price, comparePrice, stock, downloadUrl FROM `BookVariant` WHERE bookId IN (' . placeholders(count($ids)) . ')', $ids), 'bookId') : [];
    $categories = categories_by_id(array_column($books, 'categoryId'));

    $books = array_map(function ($b) use ($variants, $categories) {
        $c = $categories[$b['categoryId']] ?? null;
        $b['category'] = $c ? ['id' => $c['id'], 'name' => $c['name']] : null;
        // Never send PDF links to the list; just whether one exists.
        $b['variants'] = array_map(fn($v) => [
            'format' => $v['format'], 'price' => $v['price'], 'comparePrice' => $v['comparePrice'], 'stock' => $v['stock'], 'hasFile' => $v['downloadUrl'] !== '',
        ], $variants[$b['id']] ?? []);
        $b['_count'] = ['audioLinks' => (int) $b['audioLinkCount'], 'orderItems' => (int) $b['orderItemCount']];
        unset($b['categoryId'], $b['audioLinkCount'], $b['orderItemCount']);
        return $b;
    }, $books);

    $total = (int) scalar("SELECT COUNT(*) FROM `Book` b WHERE $whereSql", $params);
    $counts = [];
    foreach (BOOK_TAB_SQL as $t => $sql) $counts[$t] = (int) scalar("SELECT COUNT(*) FROM `Book` b WHERE $sql");

    ok(['books' => $books, 'total' => $total, 'page' => $page, 'pages' => pages_for($total, $limit), 'counts' => $counts]);
});

/**
 * Checks the book fields of the editor's body. $partial = only check the fields that were sent.
 * Returns the cleaned fields (only those present when partial).
 */
function parse_book_fields(array $b, bool $partial): array
{
    $out = [];
    $has = fn(string $k) => array_key_exists($k, $b);

    foreach (['title' => 'Title is required', 'author' => 'Author is required', 'categoryId' => 'Category is required'] as $k => $msg) {
        if (!$partial || $has($k)) {
            $v = is_string($b[$k] ?? null) ? trim($b[$k]) : '';
            if ($v === '') err($msg);
            $out[$k] = $v;
        }
    }
    if (isset($out['categoryId']) && !scalar('SELECT 1 FROM `Category` WHERE id = ?', [$out['categoryId']])) err('Category not found');

    foreach (['slug', 'description', 'isbn', 'imageUrl'] as $k) {
        if ($has($k)) {
            if ($b[$k] !== null && !is_string($b[$k])) err("$k must be text");
            $out[$k] = (string) $b[$k];
        } elseif (!$partial && $k !== 'slug') {
            $out[$k] = '';
        }
    }
    if ($has('images')) {
        if (!is_string($b['images'])) err('images must be text');
        $out['images'] = $b['images'];
    } elseif (!$partial) {
        $out['images'] = '[]';
    }
    if ($has('pages')) {
        if (!is_int($b['pages'])) err('Pages must be a whole number');
        $out['pages'] = $b['pages'];
    } elseif (!$partial) {
        $out['pages'] = 0;
    }
    foreach (['featured' => false, 'published' => true] as $k => $default) {
        if ($has($k)) {
            if (!is_bool($b[$k])) err("$k must be true or false");
            $out[$k] = $b[$k];
        } elseif (!$partial) {
            $out[$k] = $default;
        }
    }
    return $out;
}

/** The full book for the editor: category, all variants (with file links), audio links, order count. */
function admin_full_book(string $slug): ?array
{
    $book = one('SELECT * FROM `Book` WHERE slug = ?', [$slug]);
    if (!$book) return null;
    $c = one('SELECT id, name FROM `Category` WHERE id = ?', [$book['categoryId']]);
    $book['category'] = $c;
    $book['variants'] = all('SELECT * FROM `BookVariant` WHERE bookId = ?', [$book['id']]);
    $book['audioLinks'] = all('SELECT * FROM `BookAudioLink` WHERE bookId = ? ORDER BY sortOrder ASC', [$book['id']]);
    $book['_count'] = ['orderItems' => (int) scalar('SELECT COUNT(*) FROM `OrderItem` WHERE bookId = ?', [$book['id']])];
    return $book;
}

function replace_audio_links(string $bookId, array $links): void
{
    q('DELETE FROM `BookAudioLink` WHERE bookId = ?', [$bookId]);
    foreach ($links as $l) insert('BookAudioLink', ['bookId' => $bookId] + $l);
}

route('POST', '/admin/books', function () {
    require_admin();
    $b = body();
    $fields = parse_book_fields($b, false);
    [$verr, $variants] = parse_variants($b['variants'] ?? null);
    if ($verr) err($verr);
    [$aerr, $audio] = parse_audio_links($b['audioLinks'] ?? null);
    if ($aerr) err($aerr);
    if ($fields['published'] && ($problem = publish_problem($variants))) err($problem);

    $id = transaction(function () use ($fields, $variants, $audio) {
        $slug = ($fields['slug'] ?? '') !== '' ? $fields['slug'] : unique_book_slug($fields['title']);
        if (scalar('SELECT 1 FROM `Book` WHERE slug = ?', [$slug])) err('Another book already uses that web address.', 409);
        $id = insert('Book', ['slug' => $slug, 'featuredAt' => $fields['featured'] ? now_db() : null] + $fields, true);
        replace_audio_links($id, $audio);
        save_variants($id, $variants);
        if ($fields['featured']) enforce_max_featured();
        return $id;
    });
    ok(one('SELECT * FROM `Book` WHERE id = ?', [$id]), 201);
});

route('GET', '/admin/books/{slug}', function (array $p) {
    require_admin();
    $book = admin_full_book($p['slug']);
    if (!$book) err('Book not found', 404);
    ok(['book' => $book, 'featuredCount' => (int) scalar('SELECT COUNT(*) FROM `Book` WHERE featured = 1')]);
});

route('PUT', '/admin/books/{slug}', function (array $p) {
    require_admin();
    $book = one('SELECT * FROM `Book` WHERE slug = ?', [$p['slug']]);
    if (!$book) err('Book not found', 404);
    $b = body();

    // Only the fields that were sent change; a missing "variants" or "audioLinks" leaves those as they are.
    $fields = parse_book_fields($b, true);
    $variants = null;
    if (array_key_exists('variants', $b)) {
        [$verr, $variants] = parse_variants($b['variants']);
        if ($verr) err($verr);
    }
    $audio = null;
    if (array_key_exists('audioLinks', $b)) {
        [$aerr, $audio] = parse_audio_links($b['audioLinks']);
        if ($aerr) err($aerr);
    }

    $willPublish = $fields['published'] ?? $book['published'];
    $problem = publish_problem($variants ?? all('SELECT format, downloadUrl FROM `BookVariant` WHERE bookId = ?', [$book['id']]));
    if ($willPublish && $problem) err($problem);

    $data = $fields;
    unset($data['featured'], $data['slug']);
    if (array_key_exists('featured', $fields) && $fields['featured'] !== $book['featured']) {
        $data['featured'] = $fields['featured'];
        $data['featuredAt'] = $fields['featured'] ? now_db() : null;
    }
    if (($fields['slug'] ?? '') !== '' && $fields['slug'] !== $p['slug']) $data['slug'] = unique_book_slug($fields['slug'], $book['id']);

    $newSlug = transaction(function () use ($book, $data, $variants, $audio) {
        if ($variants !== null && ($verr = save_variants($book['id'], $variants))) err($verr);
        update('Book', $data, ['id' => $book['id']], true);
        if ($audio !== null) replace_audio_links($book['id'], $audio);
        if (($data['featured'] ?? null) === true) enforce_max_featured();
        return $data['slug'] ?? $book['slug'];
    });
    ok(admin_full_book($newSlug));
});

route('DELETE', '/admin/books/{slug}', function (array $p) {
    require_admin();
    $book = one('SELECT id FROM `Book` WHERE slug = ?', [$p['slug']]);
    if (!$book) err('Book not found', 404);
    if (scalar('SELECT COUNT(*) FROM `OrderItem` WHERE bookId = ?', [$book['id']]) > 0) {
        err("This book has been ordered, so deleting it would break customers' orders and downloads. Hide it instead.", 409);
    }
    transaction(function () use ($book) {
        q('DELETE ci FROM `CartItem` ci JOIN `BookVariant` v ON v.id = ci.variantId WHERE v.bookId = ?', [$book['id']]);
        q('DELETE FROM `WishlistItem` WHERE bookId = ?', [$book['id']]);
        q('DELETE FROM `Review` WHERE bookId = ?', [$book['id']]);
        q('DELETE FROM `Book` WHERE id = ?', [$book['id']]); // variants and audio links go with it (ON DELETE CASCADE)
    });
    ok(['message' => 'Book deleted']);
});

/* ---------- Homepage picks ---------- */

function featured_payload(): array
{
    $books = all('SELECT id, title, slug, imageUrl, published, categoryId FROM `Book` WHERE featured = 1 ORDER BY featuredAt DESC');
    $ids = array_column($books, 'id');
    $variants = $ids ? group_by(all('SELECT bookId, format, price, downloadUrl FROM `BookVariant` WHERE bookId IN (' . placeholders(count($ids)) . ')', $ids), 'bookId') : [];
    $categories = categories_by_id(array_column($books, 'categoryId'));
    $books = array_map(function ($b) use ($variants, $categories) {
        $vs = $variants[$b['id']] ?? [];
        $b['category'] = isset($categories[$b['categoryId']]) ? ['name' => $categories[$b['categoryId']]['name']] : null;
        $b['ready'] = !array_filter($vs, fn($v) => $v['format'] === 'SOFTCOPY' && $v['downloadUrl'] === '');
        // Same as the old Math.min(): a book with no formats had Infinity, which JSON sends as null.
        $b['price'] = $vs ? min(array_column($vs, 'price')) : null;
        unset($b['categoryId']);
        return $b;
    }, $books);
    return ['books' => $books, 'max' => MAX_FEATURED];
}

/** The homepage picks ("Start with these"), in the order the homepage shows them. */
route('GET', '/admin/featured', function () {
    require_admin();
    ok(featured_payload());
});

/**
 * Replaces the homepage picks. Body: { bookIds: string[] } in display order (first = shown first).
 * The homepage sorts by featuredAt (newest first), so each pick gets a timestamp one second apart.
 */
route('PUT', '/admin/featured', function () {
    require_admin();
    $bookIds = body()['bookIds'] ?? null;
    if (!is_array($bookIds) || array_filter($bookIds, fn($id) => !is_string($id))) err('Send a list of book ids');
    $ids = array_values(array_unique($bookIds));
    if (count($ids) > MAX_FEATURED) err('The homepage shows up to ' . MAX_FEATURED . ' books.');

    $found = $ids ? all('SELECT id, published, title FROM `Book` WHERE id IN (' . placeholders(count($ids)) . ')', $ids) : [];
    if (count($found) !== count($ids)) err('One of those books no longer exists.');
    foreach ($found as $f) {
        if (!$f['published']) err("\"{$f['title']}\" is hidden, so it can't be shown on the homepage. Put it on the store first.");
    }

    transaction(function () use ($ids) {
        if ($ids) q('UPDATE `Book` SET featured = 0, featuredAt = NULL WHERE featured = 1 AND id NOT IN (' . placeholders(count($ids)) . ')', $ids);
        else q('UPDATE `Book` SET featured = 0, featuredAt = NULL WHERE featured = 1');
        foreach ($ids as $i => $id) update('Book', ['featured' => true, 'featuredAt' => now_db(-$i)], ['id' => $id]);
    });
    ok(featured_payload());
});

/* ---------- Categories ---------- */

function category_with_count(string $id): ?array
{
    $c = one('SELECT c.*, (SELECT COUNT(*) FROM `Book` b WHERE b.categoryId = c.id) AS bookCount FROM `Category` c WHERE c.id = ?', [$id]);
    if (!$c) return null;
    $c['_count'] = ['books' => (int) $c['bookCount']];
    unset($c['bookCount']);
    return $c;
}

/** Categories in shop order, with how many books each has. */
route('GET', '/admin/categories', function () {
    require_admin();
    $rows = all('SELECT c.*, (SELECT COUNT(*) FROM `Book` b WHERE b.categoryId = c.id) AS bookCount FROM `Category` c ORDER BY c.sortOrder ASC, c.name ASC');
    ok(array_map(function ($c) {
        $c['_count'] = ['books' => (int) $c['bookCount']];
        unset($c['bookCount']);
        return $c;
    }, $rows));
});

route('POST', '/admin/categories', function () {
    require_admin();
    $b = body();
    $name = str_field($b, 'name');
    $slug = str_field($b, 'slug') ?: slugify($name);
    if ($name === '') err('Name is required');
    if ($slug === '') err('Slug is required');
    $icon = str_field($b, 'icon');
    if (mb_strlen($icon) > 60) err('Icon must be 60 characters or fewer');
    if (scalar('SELECT 1 FROM `Category` WHERE name = ? OR slug = ?', [$name, $slug])) err('A category with that name or web address already exists.');

    $last = (int) (scalar('SELECT MAX(sortOrder) FROM `Category`') ?? 0);
    $id = insert('Category', [
        'name' => $name, 'slug' => $slug, 'description' => str_field($b, 'description'),
        'imageUrl' => str_field($b, 'imageUrl'), 'icon' => $icon, 'sortOrder' => $last + 1,
    ]);
    ok(one('SELECT * FROM `Category` WHERE id = ?', [$id]), 201);
});

route('PUT', '/admin/categories/{id}', function (array $p) {
    require_admin();
    if (!scalar('SELECT 1 FROM `Category` WHERE id = ?', [$p['id']])) err('Category not found', 404);
    $b = body();
    $data = [];
    if (array_key_exists('name', $b)) {
        $data['name'] = trim((string) $b['name']);
        if ($data['name'] === '') err('Give the category a name.');
    }
    if (array_key_exists('slug', $b)) $data['slug'] = slugify((string) $b['slug']) ?: slugify((string) ($b['name'] ?? ''));
    if (array_key_exists('description', $b)) $data['description'] = (string) $b['description'];
    if (array_key_exists('imageUrl', $b)) $data['imageUrl'] = (string) $b['imageUrl'];
    if (array_key_exists('icon', $b)) $data['icon'] = mb_substr((string) $b['icon'], 0, 60);

    $clash = [];
    $params = [$p['id']];
    if (!empty($data['name'])) { $clash[] = 'name = ?'; $params[] = $data['name']; }
    if (!empty($data['slug'])) { $clash[] = 'slug = ?'; $params[] = $data['slug']; }
    if ($clash && scalar('SELECT 1 FROM `Category` WHERE id <> ? AND (' . implode(' OR ', $clash) . ')', $params)) {
        err('Another category already uses that name or web address.');
    }
    if ($data) update('Category', $data, ['id' => $p['id']]);
    ok(category_with_count($p['id']));
});

route('DELETE', '/admin/categories/{id}', function (array $p) {
    require_admin();
    $count = (int) scalar('SELECT COUNT(*) FROM `Book` WHERE categoryId = ?', [$p['id']]);
    if ($count > 0) err("Move this category's $count book" . ($count === 1 ? '' : 's') . ' to another category first.', 409);
    if (!q('DELETE FROM `Category` WHERE id = ?', [$p['id']])->rowCount()) err('Category not found', 404);
    ok(['message' => 'Category deleted']);
});

/** Saves the shop order of categories. Body: { ids: string[] } first to last. */
route('POST', '/admin/categories/reorder', function () {
    require_admin();
    $ids = body()['ids'] ?? null;
    if (!is_array($ids) || array_filter($ids, fn($i) => !is_string($i))) err('Send a list of category ids');
    transaction(function () use ($ids) {
        foreach (array_values($ids) as $i => $id) update('Category', ['sortOrder' => $i + 1], ['id' => $id]);
    });
    ok(['saved' => true]);
});
