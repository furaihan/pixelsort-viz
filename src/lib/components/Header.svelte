<script lang="ts">
  import Lock from '@lucide/svelte/icons/lock';
  import CircleQuestionMark from '@lucide/svelte/icons/circle-question-mark';
  import { app } from '../stores/appState.svelte';
  import { i18n } from '../i18n/index.svelte';
  import type { TranslationKey } from '../i18n/messages';
  import { theme } from '../theme/index.svelte';
  import { THEME_LIST } from '../theme/palettes';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Badge } from '$lib/components/ui/badge/index.js';
  import * as Select from '$lib/components/ui/select/index.js';

  let { onopenGuide }: { onopenGuide: () => void } = $props();

  $effect(() => {
    theme.syncCurrent();
  });

  $effect(() => {
    i18n.syncLocale();
  });

  const statusTone =
    'data-[tone=live]:border-focal/60 data-[tone=live]:text-focal data-[tone=paused]:border-rule-strong data-[tone=paused]:text-muted data-[tone=done]:border-accent/60 data-[tone=done]:text-accent data-[tone=error]:border-danger/60 data-[tone=error]:text-danger';
</script>

<header
  class="flex min-h-[58px] w-full flex-wrap items-center justify-between gap-4 gap-y-1.5 border-b border-rule bg-panel/90 px-6 py-2 backdrop-blur-[8px] narrow:gap-2 narrow:px-3.5 tiny:gap-1.5"
>
  <a
    class="inline-flex min-w-0 items-baseline gap-3 text-text no-underline hover:text-text"
    href="/"
    aria-label={i18n.t('app.homeLabel')}
  >
    <span class="text-[23px] font-bold tracking-[-0.02em] whitespace-nowrap tight:text-[18px]">
      PIXEL SORT
    </span>
    <span class="mono text-[11px] font-bold tracking-[0.14em] text-structure tight:hidden">
      {i18n.t('app.notebookTag')}
    </span>
  </a>

  <div
    class="flex min-w-0 flex-wrap items-center justify-end gap-2.5 gap-y-1.5 narrow:gap-1.5 tight:basis-full tight:justify-between tight:gap-1"
  >
    <span
      class="inline-flex items-center gap-1.5 mono text-[11px] font-bold tracking-[0.1em] text-muted-2 narrow:hidden [&_svg]:text-structure"
    >
      <Lock size={12} aria-hidden="true" focusable="false" />
      {i18n.t('common.local100')}
    </span>
    <Badge
      variant={app.statusTone === 'live'
        ? 'focal'
        : app.statusTone === 'done'
          ? 'accent'
          : app.statusTone === 'error'
            ? 'destructive'
            : 'outline'}
      class="tiny:hidden {app.statusTone === 'live'
        ? 'border-focal/60'
        : app.statusTone === 'paused'
          ? 'border-rule-strong text-muted'
          : app.statusTone === 'done'
            ? 'border-accent/60'
            : app.statusTone === 'error'
              ? 'border-danger/60'
              : ''}"
      data-tone={app.statusTone}
      role="status"
      aria-live="polite"
    >
      <span
        class="size-1.5 rounded-full bg-current {app.isRunning ? 'animate-pulse-soft' : ''}"
        aria-hidden="true"
      ></span>
      {i18n.statusLabel(app.status)}
    </Badge>
    <Button
      variant="ghost"
      size="sm"
      class="narrow:size-11 narrow:gap-0 narrow:p-0 narrow:text-[0px] tight:size-10 narrow:[&_svg]:size-4"
      type="button"
      onclick={onopenGuide}
    >
      <CircleQuestionMark size={15} aria-hidden="true" focusable="false" />
      {i18n.t('common.howWorks')}
    </Button>
    <label class="sr-only" for="theme-select">{i18n.t('theme.label')}</label>
    <Select.Root type="single" bind:value={theme.current}>
      <Select.Trigger
        id="theme-select"
        size="sm"
        aria-label={i18n.t('theme.label')}
        class="max-w-[150px] min-w-0 mono text-[11px] narrow:min-h-11 tight:max-w-[112px]"
      >
        {i18n.t(
          (THEME_LIST.find((option) => option.id === theme.current)?.nameKey ??
            'theme.warmGraphite') as TranslationKey,
        )}
      </Select.Trigger>
      <Select.Content>
        {#each THEME_LIST as option}
          <Select.Item value={option.id} label={i18n.t(option.nameKey as TranslationKey)} />
        {/each}
      </Select.Content>
    </Select.Root>
    <label class="sr-only" for="language-select">{i18n.t('language.label')}</label>
    <Select.Root type="single" bind:value={i18n.locale}>
      <Select.Trigger
        id="language-select"
        size="sm"
        aria-label={i18n.t('language.label')}
        class="max-w-[150px] min-w-0 mono text-[11px] narrow:min-h-11 tight:max-w-[112px]"
      >
        {i18n.locale === 'id' ? i18n.t('language.indonesian') : i18n.t('language.english')}
      </Select.Trigger>
      <Select.Content>
        <Select.Item value="en" label={i18n.t('language.english')} />
        <Select.Item value="id" label={i18n.t('language.indonesian')} />
      </Select.Content>
    </Select.Root>
  </div>
</header>
