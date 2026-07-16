<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Editor } from '@tiptap/core';
  import StarterKit from '@tiptap/starter-kit';
  import Highlight from '@tiptap/extension-highlight';
  import Subscript from '@tiptap/extension-subscript';
  import Superscript from '@tiptap/extension-superscript';
  import LinkExt from '@tiptap/extension-link';
  import ImageExt from '@tiptap/extension-image';
  import TextAlign from '@tiptap/extension-text-align';
  import Placeholder from '@tiptap/extension-placeholder';
  import Underline from '@tiptap/extension-underline';
  import Heading from '@tiptap/extension-heading';
  import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
  import { Mathematics } from '@tiptap/extension-mathematics';
  import { marked } from 'marked';
  import TurndownService from 'turndown';
  import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
  import { common, createLowlight } from 'lowlight';
  import {
    Bold, Italic, Strikethrough, Highlighter, Code, Code2,
    Link, Image, Quote, Minus, Sigma,
    AlignLeft, AlignCenter, AlignRight,
    Undo2, Redo2,
    List, ListOrdered, Table2,
    Superscript as SuperscriptIcon,
    Subscript as SubscriptIcon,
    Type, ChevronDown,
    Underline as UnderlineIcon,
    Heading1, Heading2, Heading3, Heading4, Heading5, Heading6,
    Pilcrow,
  } from '@lucide/svelte';

  // ── Props ────────────────────────────────────────────────────────────────────
  let {
    markdown = '',
    placeholder = 'Tell the reader something worth remembering…',
    onContentChange,
    onReady,
    title = '',
    onTitleInput,
    onTitleBlur,
    titleDisabled = false,
    autoFocusTitle = false,
  }: {
    markdown?: string;
    placeholder?: string;
    onContentChange?: (md: string) => void;
    onReady?: (api: { getMarkdown: () => string; getHTML: () => string }) => void;
    title?: string;
    onTitleInput?: (e: Event) => void;
    onTitleBlur?: (e: Event) => void;
    titleDisabled?: boolean;
    autoFocusTitle?: boolean;
  } = $props();

  // ── DOM refs ─────────────────────────────────────────────────────────────────
  let editorEl: HTMLDivElement;
  let titleInputEl: HTMLTextAreaElement | undefined;
  let styleDropdownEl: HTMLDivElement | undefined;

  // ── Editor state ─────────────────────────────────────────────────────────────
  let editor: Editor | null = null;
  let activeBlockEl: HTMLElement | null = null;
  let isUpdatingFromProp = false;
  let lastEmittedMarkdown = markdown;

  let activeStates = $state<Record<string, boolean>>({});
  let activeTextAlign = $state<string>('left');
  let styleDropdownOpen = $state(false);
  // ── Markdown pipeline ────────────────────────────────────────────────────────
  const lowlight = createLowlight(common);

  const AnchoredHeading = Heading.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        id: {
          default: null,
          parseHTML: (el) => el.getAttribute('id'),
          renderHTML: (attrs) => attrs.id ? { id: attrs.id } : {},
        },
      };
    },
  });

  const turndownService = new TurndownService({
    headingStyle: 'atx', hr: '---', bulletListMarker: '-',
    codeBlockStyle: 'fenced', emDelimiter: '*', strongDelimiter: '**',
    linkStyle: 'inlined', linkReferenceStyle: 'full',
  });

  function escAttr(v: string) {
    return v.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function headingId(text: string) {
    return text.replace(/<[^>]*>|[*_`]/g,'').replace(/^\s*\d+(?:\.\d+)*\.??\s*/,'')
      .trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'') || 'section';
  }

  function preprocessForEditor(md: string): string {
    let o = md;
    o = o.replace(/\$\$\s*\n?([\s\S]*?)\n?\s*\$\$/g, (_,l) =>
      `<div data-type="block-math" data-latex="${escAttr(l.trim())}"></div>`);
    o = o.replace(/(?<!\$)\$([^$\n]+)\$(?!\$)/g, (_,l) =>
      `<span data-type="inline-math" data-latex="${escAttr(l.trim())}"></span>`);
    o = o.replace(/^(#{1,6})\s+(.+?)(?:\s+\{#([A-Za-z][\w-]*)\})?\s*$/gm,
      (_, hashes, text, id) => {
        const anchor = id || headingId(text);
        return `<h${hashes.length} id="${escAttr(anchor)}">${text}</h${hashes.length}>`;
      });
    o = o.replace(/(?<!=)==(.+?)==(?!=)/g, '<mark>$1</mark>');
    o = o.replace(/\^(.+?)\^/g, '<sup>$1</sup>');
    o = o.replace(/(?<!~)~(?!~)(.+?)~(?!~)/g, '<sub>$1</sub>');
    o = o.replace(/::: (center|left|right)\s*([\s\S]*?):::/g, (_, align, inner) =>
      inner.trim().split(/\n{2,}/).map((p: string) => {
        const c = p.replace(/\n/g,'<br>').trim();
        return c ? `<p style="text-align:${align}">${c}</p>` : '';
      }).join('\n'));
    return o;
  }

  function mdToHtml(md: string): string {
    if (!md) return '';
    return marked.parse(preprocessForEditor(md), { breaks: true, gfm: true }) as string;
  }

  function htmlToMd(html: string): string {
    if (!html || html === '<p></p>') return '';
    return turndownService.turndown(html).trim();
  }

  // Turndown custom rules
  turndownService.addRule('strikethrough', { filter:['s','del'], replacement:(c)=>`~~${c}~~` });
  turndownService.addRule('highlight', { filter:'mark', replacement:(c)=>`==${c}==` });
  turndownService.addRule('subscript', { filter:'sub', replacement:(c)=>`~${c}~` });
  turndownService.addRule('superscript', { filter:'sup', replacement:(c)=>`^${c}^` });
  turndownService.addRule('underline', { filter:'u', replacement:(c)=>`<u>${c}</u>` });
  turndownService.addRule('inlineMath', {
    filter:(n)=>n.nodeName==='SPAN'&&(n as HTMLElement).dataset.type==='inline-math',
    replacement:(_,n)=>`$${(n as HTMLElement).dataset.latex||''}$`,
  });
  turndownService.addRule('blockMath', {
    filter:(n)=>n.nodeName==='DIV'&&(n as HTMLElement).dataset.type==='block-math',
    replacement:(_,n)=>`\n\n$$\n${(n as HTMLElement).dataset.latex||''}\n$$\n\n`,
  });
  turndownService.addRule('anchoredHeading', {
    filter:(n)=>/^H[1-6]$/.test(n.nodeName),
    replacement:(c,n)=>{
      const lvl=Number(n.nodeName.slice(1));
      const id=(n as HTMLElement).id;
      return `\n\n${'#'.repeat(lvl)} ${c.trim()}${id?` {#${id}}`:''}\n\n`;
    },
  });
  turndownService.addRule('table', {
    filter:'table',
    replacement:(_,n)=>{
      const rows=Array.from((n as HTMLTableElement).rows);
      if(!rows.length) return '';
      const cell=(c: HTMLTableCellElement)=>
        turndownService.turndown(c.innerHTML).trim().replace(/\|/g,'\\|').replace(/\n+/g,'<br>');
      const line=(r: HTMLTableRowElement)=>`| ${Array.from(r.cells).map(cell).join(' | ')} |`;
      const h=rows[0], div=`| ${Array.from(h.cells).map(()=>'---').join(' | ')} |`;
      return `\n\n${line(h)}\n${div}\n${rows.slice(1).map(line).join('\n')}\n\n`;
    },
  });
  turndownService.addRule('textAlign', {
    filter:(n)=>{
      if(!['P','H1','H2','H3','H4','H5','H6'].includes(n.nodeName)) return false;
      const el=n as HTMLElement;
      return !!el.style?.textAlign && el.style.textAlign!=='left';
    },
    replacement:(c,n)=>`::: ${(n as HTMLElement).style.textAlign}\n${c}\n:::`,
  });

  // Smart markdown paste
  function looksLikeMarkdown(text: string) {
    return /(^|\n)\s{0,3}(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s?|```|~~~|\|.*\||---+\s*$)|\[.+?\]\(.+?\)|\*\*.+?\*\*|__.+?__|`[^`]+`|!\[.*?\]\(.+?\)/m.test(text);
  }
  function handleMarkdownPaste(event: ClipboardEvent): boolean {
    const text = event.clipboardData?.getData('text/plain')?.replace(/\r\n?/g,'\n');
    if (!editor || !text || !looksLikeMarkdown(text)) return false;
    event.preventDefault();
    editor.chain().focus().insertContent(mdToHtml(text)).run();
    return true;
  }

  // ── Active state tracking ────────────────────────────────────────────────────
  // Each mark/node has its own $state so toggling one never resets another.
  function trackActiveStates() {
    if (!editor) return;
    activeStates = {
      bold:        editor.isActive('bold'),
      italic:      editor.isActive('italic'),
      strike:      editor.isActive('strike'),
      underline:   editor.isActive('underline'),
      highlight:   editor.isActive('highlight'),
      code:        editor.isActive('code'),
      subscript:   editor.isActive('subscript'),
      superscript: editor.isActive('superscript'),
      link:        editor.isActive('link'),
      blockquote:  editor.isActive('blockquote'),
      codeBlock:   editor.isActive('codeBlock'),
      orderedList: editor.isActive('orderedList'),
      bulletList:  editor.isActive('bulletList'),
      h1: editor.isActive('heading', { level: 1 }),
      h2: editor.isActive('heading', { level: 2 }),
      h3: editor.isActive('heading', { level: 3 }),
      h4: editor.isActive('heading', { level: 4 }),
      h5: editor.isActive('heading', { level: 5 }),
      h6: editor.isActive('heading', { level: 6 }),
    };
    activeTextAlign = editor.isActive({ textAlign: 'center' }) ? 'center'
      : editor.isActive({ textAlign: 'right' }) ? 'right' : 'left';
  }

  function updateActiveLine() {
    if (!editor) return;
    activeBlockEl?.classList.remove('is-editor-active-line');
    const { node } = editor.view.domAtPos(editor.state.selection.from);
    const el = node.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : node.parentElement;
    activeBlockEl = el?.closest('p,h1,h2,h3,h4,h5,h6,li,pre') ?? null;
    activeBlockEl?.classList.add('is-editor-active-line');
  }

  // ── Mount ────────────────────────────────────────────────────────────────────
  onMount(() => {
    if (autoFocusTitle && titleInputEl) titleInputEl.focus();

    editor = new Editor({
      element: editorEl,
      extensions: [
        StarterKit.configure({ heading: false, codeBlock: false }),
        AnchoredHeading.configure({ levels: [1,2,3,4,5,6] }),
        CodeBlockLowlight.configure({ lowlight }),
        Table.configure({ resizable: true, lastColumnResizable: false }),
        TableRow, TableHeader, TableCell,
        Mathematics.configure({ katexOptions: { throwOnError: false } }),
        Highlight.configure({ multicolor: false }),
        Subscript, Superscript, Underline,
        LinkExt.configure({
          openOnClick: false,
          HTMLAttributes: { rel: 'noopener noreferrer', class: 'editor-link' },
        }),
        ImageExt.configure({ inline: false, allowBase64: false }),
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
        Placeholder.configure({ placeholder }),
      ],
      content: mdToHtml(markdown),
      editorProps: {
        handlePaste: (_view, event) => handleMarkdownPaste(event),
        attributes: { 'aria-label': 'Essay body', 'data-gramm': 'false', 'spellcheck': 'true' },
      },
      onUpdate: () => {
        if (isUpdatingFromProp) return;
        trackActiveStates();
        requestAnimationFrame(updateActiveLine);
        const md = htmlToMd(editor!.getHTML());
        lastEmittedMarkdown = md;
        onContentChange?.(md);
      },
      onSelectionUpdate: () => { trackActiveStates(); updateActiveLine(); },
    });

    trackActiveStates();
    requestAnimationFrame(updateActiveLine);
    onReady?.({ getMarkdown: () => htmlToMd(editor!.getHTML()), getHTML: () => editor!.getHTML() });

    function onOutsideClick(e: MouseEvent) {
      if (styleDropdownOpen && styleDropdownEl && !styleDropdownEl.contains(e.target as Node))
        styleDropdownOpen = false;
    }
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  });

  $effect(() => {
    if (!editor) return;
    if (markdown !== lastEmittedMarkdown) {
      isUpdatingFromProp = true;
      editor.commands.setContent(mdToHtml(markdown), { emitUpdate: false });
      lastEmittedMarkdown = markdown;
      isUpdatingFromProp = false;
      trackActiveStates();
      requestAnimationFrame(updateActiveLine);
    }
  });

  $effect(() => {
    if (!editor || !placeholder) return;
    editor.extensionManager.extensions
      .filter((e: any) => e.name === 'placeholder')
      .forEach((e: any) => { e.options.placeholder = placeholder; e.storage?.placeholder?.reset?.(); });
  });

  onDestroy(() => { editor?.destroy(); editor = null; });

  // ── Derived toolbar state ────────────────────────────────────────────────────
  function isActive(name: string) { return !!activeStates[name]; }

  const styleOptions = [
    { value: 'normal', label: 'Normal', Icon: Pilcrow },
    { value: '1',      label: 'Heading 1', Icon: Heading1 },
    { value: '2',      label: 'Heading 2', Icon: Heading2 },
    { value: '3',      label: 'Heading 3', Icon: Heading3 },
    { value: '4',      label: 'Heading 4', Icon: Heading4 },
    { value: '5',      label: 'Heading 5', Icon: Heading5 },
    { value: '6',      label: 'Heading 6', Icon: Heading6 },
  ];

  let styleValue = $derived(
    isActive('h1')?'1':isActive('h2')?'2':isActive('h3')?'3':
    isActive('h4')?'4':isActive('h5')?'5':isActive('h6')?'6':'normal'
  );
  let styleLabel = $derived(styleOptions.find(o=>o.value===styleValue)?.label ?? 'Normal text');

  let positionIndex = $derived(isActive('superscript')?1:isActive('subscript')?2:0);
  const positionSteps = ['normal','superscript','subscript'] as const;

  let alignIndex = $derived(activeTextAlign==='center'?1:activeTextAlign==='right'?2:0);
  const alignSteps = ['left','center','right'] as const;

  // ── Toolbar actions ──────────────────────────────────────────────────────────

  // Run an editor command and immediately refresh active states so buttons
  // highlight without waiting for the next onUpdate / onSelectionUpdate cycle.
  // rAF defers the read until after ProseMirror has committed the transaction
  // and restored stored marks — prevents block commands (setTextAlign etc.)
  // from falsely zeroing out mark states.
  function run(fn: () => void) {
    fn();
    requestAnimationFrame(trackActiveStates);
  }

  function applyStyle(value: string) {
    styleDropdownOpen = false;
    run(() => {
      if (value === 'normal') editor?.chain().focus().setParagraph().run();
      else editor?.chain().focus().toggleHeading({ level: Number(value) as 1|2|3|4|5|6 }).run();
    });
  }

  function setPosition(index: number) {
    if (!editor) return;
    const isSup = editor.isActive('superscript');
    const isSub = editor.isActive('subscript');
    const chain = editor.chain().focus();
    if (isSup) chain.toggleSuperscript();
    if (isSub) chain.toggleSubscript();
    if (index === 1 && !isSup) chain.toggleSuperscript();
    if (index === 2 && !isSub) chain.toggleSubscript();
    chain.run();
    requestAnimationFrame(trackActiveStates);
  }

  function setAlign(index: number) {
    run(() => editor?.chain().focus().setTextAlign(alignSteps[index]).run());
  }

  // Inline LaTeX — wraps selection or inserts $x$ placeholder; no dialog
  function insertLatexInline() {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const sel = editor.state.doc.textBetween(from, to);
    if (sel) editor.chain().focus().deleteSelection().insertContent(`$${sel}$`).run();
    else editor.chain().focus().insertContent('$x$').run();
  }

  // Block LaTeX — inserts fenced $$ block; no dialog
  function insertLatexBlock() {
    editor?.chain().focus().insertContent('$$\n\n$$').run();
  }

  // Link — inserts Obsidian-style [text](url) snippet; no dialog
  function insertLink() {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const sel = editor.state.doc.textBetween(from, to);
    editor.chain().focus().deleteSelection()
      .insertContent(sel ? `[${sel}](url)` : '[link text](url)').run();
  }

  // Image — inserts ![alt](url) snippet; no dialog
  function insertImage() {
    editor?.chain().focus().insertContent('![alt text](url)').run();
  }

  // Footnote — inserts [^n] with auto-incrementing n; no dialog
  function insertFootnote() {
    if (!editor) return;
    const n = (editor.getText().match(/\[\^\d+\]/g) || []).length + 1;
    editor.chain().focus().insertContent(`[^${n}]`).run();
  }

  function insertTable() {
    editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }
</script>

<!-- ═══════════════════════════════════════════════════════════════════════════
     STICKY TOOLBAR
     ════════════════════════════════════════════════════════════════════════ -->
<div class="re-toolbar" role="toolbar" aria-label="Formatting toolbar">
  <div class="re-toolbar__inner">

    <!-- History -->
    <div class="re-group">
      <button class="re-btn re-btn--ghost" title="Undo (⌘Z)"
        onclick={() => run(() => editor?.chain().focus().undo().run())}>
        <Undo2 size={14} />
      </button>
      <button class="re-btn re-btn--ghost" title="Redo (⌘⇧Z)"
        onclick={() => run(() => editor?.chain().focus().redo().run())}>
        <Redo2 size={14} />
      </button>
    </div>

    <div class="re-sep"></div>

    <!-- Style dropdown -->
    <div class="re-dropdown" bind:this={styleDropdownEl}>
      {#snippet styleIcon()}
        {#if styleValue === 'normal'}<Pilcrow size={14} />
        {:else if styleValue === '1'}<Heading1 size={14} />
        {:else if styleValue === '2'}<Heading2 size={14} />
        {:else if styleValue === '3'}<Heading3 size={14} />
        {:else if styleValue === '4'}<Heading4 size={14} />
        {:else if styleValue === '5'}<Heading5 size={14} />
        {:else}<Heading6 size={14} />
        {/if}
      {/snippet}
      <button
        class="re-dropdown__trigger"
        class:re-dropdown__trigger--open={styleDropdownOpen}
        onclick={() => (styleDropdownOpen = !styleDropdownOpen)}
        aria-haspopup="listbox"
        aria-expanded={styleDropdownOpen}
        title="Text style"
      >
        {@render styleIcon()}
        <ChevronDown size={11} class="re-dropdown__chevron" />
      </button>

      {#if styleDropdownOpen}
        <div class="re-dropdown__menu" role="listbox">
          {#each styleOptions as opt}
            <button
              role="option"
              class="re-dropdown__item"
              class:re-dropdown__item--active={styleValue === opt.value}
              data-style={opt.value}
              aria-selected={styleValue === opt.value}
              onclick={() => applyStyle(opt.value)}
            >
              <opt.Icon size={14} class="re-dropdown__item-icon" />
              {opt.label}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="re-sep"></div>

    <!-- Position slider: Normal · Superscript · Subscript -->
    <div class="re-slider" role="group" aria-label="Text position">
      <button class="re-slider__btn" class:re-slider__btn--active={positionIndex===0}
        title="Normal" onclick={() => setPosition(0)}>
        <Type size={14} />
      </button>
      <button class="re-slider__btn" class:re-slider__btn--active={positionIndex===1}
        title="Superscript" onclick={() => setPosition(1)}>
        <SuperscriptIcon size={14} />
      </button>
      <button class="re-slider__btn" class:re-slider__btn--active={positionIndex===2}
        title="Subscript" onclick={() => setPosition(2)}>
        <SubscriptIcon size={14} />
      </button>
    </div>

    <div class="re-sep"></div>

    <!-- Alignment slider: Left · Center · Right -->
    <div class="re-slider" role="group" aria-label="Text alignment">
      <button class="re-slider__btn" class:re-slider__btn--active={alignIndex===0}
        title="Align left" onclick={() => setAlign(0)}>
        <AlignLeft size={14} />
      </button>
      <button class="re-slider__btn" class:re-slider__btn--active={alignIndex===1}
        title="Align center" onclick={() => setAlign(1)}>
        <AlignCenter size={14} />
      </button>
      <button class="re-slider__btn" class:re-slider__btn--active={alignIndex===2}
        title="Align right" onclick={() => setAlign(2)}>
        <AlignRight size={14} />
      </button>
    </div>

    <div class="re-sep"></div>

    <!-- Inline marks: Bold · Italic · Underline · Strike · Highlight -->
    <div class="re-group">
      <button class="re-btn" class:re-btn--active={isActive('bold')}
        title="Bold (⌘B)" onclick={() => run(() => editor?.chain().focus().toggleBold().run())}>
        <Bold size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('italic')}
        title="Italic (⌘I)" onclick={() => run(() => editor?.chain().focus().toggleItalic().run())}>
        <Italic size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('underline')}
        title="Underline (⌘U)" onclick={() => run(() => editor?.chain().focus().toggleUnderline().run())}>
        <UnderlineIcon size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('strike')}
        title="Strikethrough" onclick={() => run(() => editor?.chain().focus().toggleStrike().run())}>
        <Strikethrough size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('highlight')}
        title="Highlight" onclick={() => run(() => editor?.chain().focus().toggleHighlight().run())}>
        <Highlighter size={14} />
      </button>
      <!-- no sep — highlight flows straight into code/latex/link/image/blocks -->
      <button class="re-btn" class:re-btn--active={isActive('code')}
        title="Inline code" onclick={() => run(() => editor?.chain().focus().toggleCode().run())}>
        <Code size={14} />
      </button>
      <button class="re-btn" title="Inline LaTeX ($…$)" onclick={insertLatexInline}>
        <Sigma size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('link')}
        title="Insert link [text](url)" onclick={insertLink}>
        <Link size={14} />
      </button>
      <button class="re-btn" title="Insert image ![alt](url)" onclick={insertImage}>
        <Image size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('codeBlock')}
        title="Code block" onclick={() => run(() => editor?.chain().focus().toggleCodeBlock().run())}>
        <Code2 size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('blockquote')}
        title="Blockquote" onclick={() => run(() => editor?.chain().focus().toggleBlockquote().run())}>
        <Quote size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('orderedList')}
        title="Ordered list" onclick={() => run(() => editor?.chain().focus().toggleOrderedList().run())}>
        <ListOrdered size={14} />
      </button>
      <button class="re-btn" class:re-btn--active={isActive('bulletList')}
        title="Bullet list" onclick={() => run(() => editor?.chain().focus().toggleBulletList().run())}>
        <List size={14} />
      </button>
      <button class="re-btn" title="Insert table" onclick={() => run(() => insertTable())}>
        <Table2 size={14} />
      </button>
      <button class="re-btn" title="Horizontal rule"
        onclick={() => run(() => editor?.chain().focus().setHorizontalRule().run())}>
        <Minus size={14} />
      </button>
    </div>

    <div class="re-sep"></div>

    <!-- Block LaTeX + Footnote -->
    <div class="re-group">
      <button class="re-btn re-btn--label" title="Block LaTeX $$…$$" onclick={insertLatexBlock}>$$</button>
      <button class="re-btn re-btn--label" title="Insert footnote [^n]" onclick={insertFootnote}>[^]</button>
    </div>

  </div>
</div>

<!-- ═══════════════════════════════════════════════════════════════════════════
     TITLE INPUT
     ════════════════════════════════════════════════════════════════════════ -->
<textarea
  bind:this={titleInputEl}
  class="re-title"
  placeholder="Title"
  value={title}
  oninput={onTitleInput}
  onblur={onTitleBlur}
  disabled={titleDisabled}
  rows={1}
></textarea>

<!-- ═══════════════════════════════════════════════════════════════════════════
     EDITOR CONTENT AREA
     ════════════════════════════════════════════════════════════════════════ -->
<div class="re-content">
  <div bind:this={editorEl}></div>
</div>
