import { describe, expect, it } from 'vitest';
import { buildInviteUrl } from '../../../js/ui/ShareCard.js';

describe('buildInviteUrl', () => {
    it('appends the referral code as a ref query param', () => {
        expect(buildInviteUrl('http://127.0.0.1:8080', '/', 'abcd1234')).toBe(
            'http://127.0.0.1:8080/?ref=abcd1234'
        );
        expect(buildInviteUrl('https://game.example.com', '/index.html', 'user-99')).toBe(
            'https://game.example.com/index.html?ref=user-99'
        );
    });

    it('returns the plain URL without a code', () => {
        expect(buildInviteUrl('https://game.example.com', '/', '')).toBe('https://game.example.com/');
        expect(buildInviteUrl('https://game.example.com', '/', null)).toBe('https://game.example.com/');
    });
});
