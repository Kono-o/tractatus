<script lang="ts">
	import Sheet from './Sheet.svelte';
	import { unfold } from '$lib/motion';

	/** Reads the barcode on the back of a book. Offered only where the browser can do it. */
	let { onfound, onclose }: { onfound: (isbn: string) => void; onclose: () => void } = $props();
	let problem = $state('');

	function watch(video: HTMLVideoElement) {
		let stopped = false;
		let stream: MediaStream | undefined;
		void (async () => {
			try {
				stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
				if (stopped) return stream.getTracks().forEach((t) => t.stop());
				video.srcObject = stream;
				await video.play();
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				const detector = new (window as any).BarcodeDetector({ formats: ['ean_13'] });
				while (!stopped) {
					const codes: { rawValue: string }[] = await detector.detect(video).catch(() => []);
					// Shops add their own codes; a book's starts with 978 or 979.
					const isbn = codes.find((c) => /^97[89]\d{10}$/.test(c.rawValue))?.rawValue;
					if (isbn && !stopped) return onfound(isbn);
					await new Promise((r) => setTimeout(r, 180));
				}
			} catch (e) {
				problem = e instanceof DOMException && e.name === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in your browser, or type the number under the barcode.' : 'The camera could not be opened. Type the number under the barcode instead.';
			}
		})();
		return () => {
			stopped = true;
			stream?.getTracks().forEach((t) => t.stop());
		};
	}
</script>

<Sheet title="Scan a barcode" {onclose}>
	{#if problem}<p class="alert" role="alert" transition:unfold>{problem}</p>
	{:else}
		<!-- svelte-ignore a11y_media_has_caption -->
		<video {@attach watch} playsinline muted></video>
		<p class="help">Point it at the barcode on the back cover.</p>
	{/if}
</Sheet>

<style>
	video {
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border-radius: 1.25rem;
		background: var(--surf);
	}
</style>
