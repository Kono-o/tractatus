/** Lets the light behind the page answer to what happens on it. */
class Light {
	/** Goes up each time something was finished: a book logged, an essay published, a goal set. */
	swells = $state(0);
	swell(): void {
		this.swells++;
	}
}

export const light = new Light();
