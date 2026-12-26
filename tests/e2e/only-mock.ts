/** These tests sign people up. A server left running from an ordinary build talks to the real project, so ask who is behind it first. */
export default async function onlyMock(): Promise<void> {
	const page = await fetch('http://localhost:4173/@ada/list/ladders-to-throw-away');
	const html = await page.text();
	if (!page.ok || !html.includes('Start here. It is short.') || /[a-z0-9]{16,}\.supabase\.co/.test(html))
		throw new Error('The app on port 4173 is not using the mock backend. Stop it and run the tests again; they build their own.');
}
