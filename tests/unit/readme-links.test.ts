import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Console warnings leave the ways out to sections of the README, so the
// sections they name have to be there under the same headings.
describe('links to the README in the sources', () => {
	it('name sections of the README', () => {
		const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
			.filter((file) => file.endsWith('.ts'))
			.map((file) => readFileSync(join('src', file), 'utf8'))
			.join('\n');
		const linked = [...sources.matchAll(/github\.com\/itteco\/embedjs#([\w-]+)/g)].map(
			(m) => m[1]
		);
		// The warning about another copy and the one about a key not read.
		expect(linked.length).toBeGreaterThanOrEqual(2);

		// Headings as GitHub turns them into anchors.
		const anchors = readFileSync('README.md', 'utf8')
			.split(/\r?\n/)
			.filter((line) => /^#{1,6} /.test(line))
			.map((line) =>
				line
					.replace(/^#+ /, '')
					.trim()
					.toLowerCase()
					.replace(/[^\w\- ]/g, '')
					.replace(/ /g, '-')
			);
		for (const anchor of linked) {
			expect(anchors, anchor).toContain(anchor);
		}
	});
});
