<script lang="ts">
	import Note from './Note.svelte';
	import Sheet from './Sheet.svelte';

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
	<Note of={problem} />
	{#if !problem}
		<!-- svelte-ignore a11y_media_has_caption -->
		<div class="finder"><video {@attach watch} playsinline muted></video><i aria-hidden="true"></i></div>
		<p class="help">Point it at the barcode on the back cover.</p>
	{/if}
</Sheet>

<style>
	.finder {
		position: relative;
		overflow: hidden;
		border-radius: 1.25rem;
	}
	/* Where to hold the barcode, and a line that looks for it. */
	i {
		position: absolute;
		inset: 32% 14%;
		border-radius: 0.875rem;
		box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.7), 0 0 0 100vmax rgb(0 0 0 / 0.35);
		overflow: hidden;
	}
	i::after {
		content: '';
		position: absolute;
		inset: 0 6% auto;
		height: 2px;
		border-radius: 2px;
		background: #fff;
		box-shadow: 0 0 14px 2px rgb(255 255 255 / 0.7);
		animation: sweep 2.2s ease-in-out infinite alternate;
	}
	@keyframes sweep {
		from { top: 12%; }
		to { top: 88%; }
	}
	video {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border-radius: 1.25rem;
		background: var(--surf);
	}
</style>
