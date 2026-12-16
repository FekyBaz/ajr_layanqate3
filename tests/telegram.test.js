import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_secret_key';
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_publishable_key';
process.env.ADMIN_API_KEY = ['test', 'admin', 'key'].join('-');
process.env.IP_SALT = 'a'.repeat(32);

const { buildTelegramNotificationMessage } = await import('../server/functions/utils/telegram.js');

const submission = {
    message: 'سبحان الله وبحمده',
    content_type: 'dhikr',
};

test('Telegram notification links stay on the canonical domain for stale or unset FRONTEND_URL', () => {
    const cases = [
        ['stale Netlify host', 'https://ajr-layanqate3.netlify.app'],
        ['unset FRONTEND_URL', ''],
    ];

    for (const [label, frontendUrl] of cases) {
        const message = buildTelegramNotificationMessage(submission, frontendUrl);
        assert.ok(
            message.includes('<a href="https://ajr-layanqate3.vercel.app/#form">ajr-layanqate3.vercel.app</a>'),
            label,
        );
        assert.doesNotMatch(message, /netlify\.app/i, label);
    }
});
