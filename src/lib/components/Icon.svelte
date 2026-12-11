<script lang="ts" module>
    export type IconName =
        | 'first'
        | 'prev'
        | 'play'
        | 'pause'
        | 'next'
        | 'last'
        | 'logo'
        | 'maximize'
        | 'restore'
        | 'fullscreen'
        | 'exit-fullscreen'
        | 'minimize'
        | 'expand'
        | 'prev-call'
        | 'next-call'
        | 'shuffle'
        | 'hierarchy'
        | 'stream'
        | 'exception'
        | 'git'
        | 'report'
        | 'code';
</script>

<script lang="ts">
    let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

<svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
>
    {#if name === 'first'}
        <path d="M18 19 9 12l9-7z" fill="currentColor" /><path d="M6 5v14" />
    {:else if name === 'prev'}
        <path d="m15 18-6-6 6-6" />
    {:else if name === 'play'}
        <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
    {:else if name === 'pause'}
        <path d="M8 5v14M16 5v14" stroke-width="3" />
    {:else if name === 'next'}
        <path d="m9 18 6-6-6-6" />
    {:else if name === 'last'}
        <path d="M6 5l9 7-9 7z" fill="currentColor" /><path d="M18 5v14" />
    {:else if name === 'prev-call'}
        <path d="m12 18-6-6 6-6M18 18l-6-6 6-6" />
    {:else if name === 'next-call'}
        <path d="m6 18 6-6-6-6M12 18l6-6-6-6" />
    {:else if name === 'shuffle'}
        <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
    {:else if name === 'logo'}
        <path d="M4 5h4M4 12h4M4 19h4M11 5h3M11 12h3M17 12h3" stroke-width="2.5" />
    {:else if name === 'maximize'}
        <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    {:else if name === 'restore'}
        <path d="M5 13h6v6M19 11h-6V5M13 11l7-7M4 20l7-7" />
    {:else if name === 'fullscreen'}
        <path d="M8 4H4v4M16 4h4v4M4 16v4h4M20 16v4h-4" />
    {:else if name === 'minimize'}
        <path d="M6 12h12" />
    {:else if name === 'expand'}
        <path d="m6 9 6 6 6-6" />
    {:else if name === 'exit-fullscreen'}
        <path d="M4 8h4V4M20 8h-4V4M8 20v-4H4M16 20v-4h4" />
    {:else if name === 'hierarchy'}
        <rect x="8.5" y="3" width="7" height="5" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /><rect x="14" y="16" width="7" height="5" rx="1" />
        <path d="M12 8v4M6.5 16v-4h11v4" />
    {:else if name === 'stream'}
        <path d="M3 16h18" /><circle cx="6" cy="19.5" r="1.5" /><circle cx="12" cy="19.5" r="1.5" /><circle cx="18" cy="19.5" r="1.5" />
        <rect x="4" y="9" width="5" height="5" rx="1" /><rect x="14" y="9" width="5" height="5" rx="1" /><path d="M10.5 11.5h2" />
    {:else if name === 'exception'}
        <rect x="3" y="3.5" width="12" height="4" rx="1" /><rect x="3" y="10" width="12" height="4" rx="1" /><rect x="3" y="16.5" width="12" height="4" rx="1" />
        <path d="M19.5 4v14M16.5 15l3 3 3-3" />
    {:else if name === 'git'}
        <circle cx="5" cy="12" r="2.5" /><circle cx="12" cy="5.5" r="2.5" /><circle cx="19" cy="12" r="2.5" /><circle cx="12" cy="18.5" r="2.5" />
        <path d="M6.8 10.2 10.2 7.3M13.8 7.3 17.2 10.2M6.8 13.8 10.2 16.7M13.8 16.7 17.2 13.8" />
    {:else if name === 'report'}
        <path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z" /><path d="M12 7v4M12 14.5v.01" />
    {:else if name === 'code'}
        <path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />
    {/if}
</svg>
