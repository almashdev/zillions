import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { ROLES, signInAs } from './helpers';

// What's new and Report a bug fit a phone for every staff role (kit portal-widgets-width, REQ-055): the kit script opens the
// staff home at 360 and 1440 with the signed-in cookie, opens both dialogs and fails when any part is past the window.
for (const role of ROLES) {
  test(`${role}: What's new and Report a bug fit at 360 and 1440`, async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== 'phone-375', 'the script measures both widths itself');
    await signInAs(page, role);
    const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
    let out = '';
    try {
      out = execFileSync('node', ['node_modules/@almash/kit/bin/portal-widgets-width.mjs', '--page', '/staff'], { env: { ...process.env, BASE_URL: baseURL!, PORTAL_COOKIE: cookie, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' }, encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      const err = e as { stdout?: string; stderr?: string };
      out = `${err.stdout ?? ''}${err.stderr ?? ''}`;
      throw new Error(`portal-widgets-width failed for ${role}:\n${out}`);
    }
    expect(out).toContain('0 problem(s)');
  });
}
