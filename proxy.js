// Vercel Routing Middleware (Edge) — executes before filesystem static lookup and cache.
// Blocks direct public access to server source code, SQL migrations, package metadata, and config files.

export const config = {
    matcher: [
        '/server/:path*',
        '/api/index.js',
        '/package.json',
        '/package-lock.json',
        '/.env:path*',
        '/model_capabilities.yaml',
        '/VERSION',
        '/vercel.json',
        '/proxy.js',
        '/scratch/:path*',
        '/scripts/:path*',
        '/:path*.sql',
        '/:path*.md',
        '/.github/:path*',
        '/changes_review.html',
        '/public/changes_review.html',
        '/client/changes_review.html',
        '/public/mobile_preview.html',
        '/client/mobile_preview.html',
        '/client/food.html',
        '/public/rwp-securitynotice.html'
    ]
};

export default function proxy() {
    return new Response('Not found', {
        status: 404,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow'
        }
    });
}
