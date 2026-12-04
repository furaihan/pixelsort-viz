<script lang="ts">
  import Code from '@lucide/svelte/icons/code';
  import CircleQuestionMark from '@lucide/svelte/icons/circle-question-mark';
  import X from '@lucide/svelte/icons/x';
  import Info from '@lucide/svelte/icons/info';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Panel from './Panel.svelte';
  import { app } from '../stores/appState.svelte';
  import { ALGORITHM_GROUPS } from '../core/sorting/registry';
  import { i18n } from '../i18n/index.svelte';
  import type { TranslationKey } from '../i18n/messages';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Badge } from '$lib/components/ui/badge/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as Select from '$lib/components/ui/select/index.js';
  import * as Popover from '$lib/components/ui/popover/index.js';

  let { onopenGuide, inline = false }: { onopenGuide: () => void; inline?: boolean } = $props();

  let selectedAlgorithm = $derived(app.algorithmId);
  let selectedLabel = $derived(
    `${i18n.algorithmName(app.algorithmId)}${app.algorithmId === 'insertion' ? ` — ${i18n.t('algorithm.recommended')}` : ''}`,
  );
  let infoOpen = $state(false);

  function propertyLabel(value: boolean | 'depends'): string {
    return i18n.propertyLabel(value);
  }

  function openReference(): void {
    infoOpen = false;
    onopenGuide();
  }
</script>

{#snippet title()}
  <svelte:element
    this={inline ? 'h3' : 'h2'}
    class={inline ? 'label' : 'panel-title'}
    id="algorithm-title"
  >
    {#if !inline}<Code size={16} aria-hidden="true" focusable="false" />{/if}
    {i18n.t('conditions.method')}
  </svelte:element>
{/snippet}

{#snippet chip()}
  <div class="flex flex-wrap items-center justify-end gap-[5px]">
    {#if app.algorithm.metadata.quadratic}
      <Badge variant="focal">{i18n.t('algorithm.quadratic')}</Badge>
    {/if}
    <Badge variant="outline">
      {i18n.categoryLabel(app.algorithm.metadata.category).toUpperCase()}
    </Badge>
  </div>
{/snippet}

<Panel {inline} labelledBy="algorithm-title" {title} {chip}>
  <div class="flex items-start gap-2">
    <div class="min-w-0 flex-1">
      <label class="sr-only" for="algorithm-select">{i18n.t('algorithm.choose')}</label>
      <Select.Root
        type="single"
        bind:value={selectedAlgorithm}
        onValueChange={(value) => {
          if (value) app.setAlgorithm(value as Parameters<typeof app.setAlgorithm>[0]);
        }}
      >
        <Select.Trigger id="algorithm-select" class="w-full">
          {selectedLabel}
        </Select.Trigger>
        <Select.Content>
          {#each ALGORITHM_GROUPS as group}
            <Select.Group>
              <Select.GroupHeading>{i18n.categoryLabel(group.category)}</Select.GroupHeading>
              {#each group.algorithms as algorithm}
                <Select.Item
                  value={algorithm.metadata.id}
                  label={`${i18n.algorithmName(algorithm.metadata.id)}${algorithm.metadata.id === 'insertion' ? ` — ${i18n.t('algorithm.recommended')}` : ''}`}
                />
              {/each}
            </Select.Group>
          {/each}
        </Select.Content>
      </Select.Root>
    </div>

    <Popover.Root bind:open={infoOpen}>
      <Popover.Trigger>
        {#snippet child({ props })}
          <Button
            variant="outline"
            size="icon"
            class="size-11 flex-none bg-inset text-structure hover:border-accent hover:text-text"
            type="button"
            aria-label={i18n.t('algorithm.about')}
            aria-expanded={infoOpen}
            {...props}
          >
            <CircleQuestionMark size={18} aria-hidden="true" focusable="false" />
          </Button>
        {/snippet}
      </Popover.Trigger>
      <Popover.Content
        side="bottom"
        align="end"
        class="max-h-[min(70vh,540px)] w-[min(340px,calc(100vw-24px))] overflow-y-auto rounded-[var(--radius-md)] border border-rule-strong bg-panel p-0 text-text"
      >
        <div class="flex items-start justify-between gap-3 border-b border-rule px-3.5 py-3">
          <div class="grid min-w-0 gap-0.5">
            <strong class="text-[14px] font-bold tracking-[-0.02em]">
              {i18n.algorithmName(app.algorithmId)}
            </strong>
            <span class="mono text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              {i18n.categoryLabel(app.algorithm.metadata.category)}
            </span>
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            class="size-6 border border-rule bg-inset text-muted hover:border-rule-strong hover:text-text"
            type="button"
            aria-label={i18n.t('common.dismiss')}
            onclick={() => (infoOpen = false)}
          >
            <X size={14} aria-hidden="true" focusable="false" />
          </Button>
        </div>

        <div class="grid gap-3 p-3.5">
          <p class="text-[12px] leading-[1.5] text-muted">
            {i18n.algorithmDescription(app.algorithmId)}
          </p>

          <dl
            class="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-rule bg-rule"
          >
            {#each [['common.best', app.algorithm.metadata.bestTime], ['common.average', app.algorithm.metadata.averageTime], ['common.worst', app.algorithm.metadata.worstTime], ['common.space', app.algorithm.metadata.spaceComplexity]] as [label, value]}
              <div class="bg-inset px-2.5 py-[9px]">
                <dt
                  class="mb-1.5 block font-mono text-[11px] leading-[1.2] font-bold tracking-[0.12em] text-muted uppercase"
                >
                  {i18n.t(label as TranslationKey)}
                </dt>
                <dd class="mt-1 mono text-[11px] leading-[1.35] font-semibold text-text">
                  {i18n.complexity(value)}
                </dd>
              </div>
            {/each}
          </dl>

          <div class="flex flex-wrap gap-1.5">
            <Badge variant="outline">
              {i18n.t('algorithm.stable', { value: propertyLabel(app.algorithm.metadata.stable) })}
            </Badge>
            <Badge variant="outline">
              {i18n.t('algorithm.inPlace', {
                value: propertyLabel(app.algorithm.metadata.inPlace),
              })}
            </Badge>
          </div>

          {#if app.algorithm.metadata.notes?.length}
            <ul class="m-0 grid list-none gap-[7px] p-0">
              {#each i18n.algorithmNotes(app.algorithmId) as note}
                <li
                  class="flex items-start gap-[7px] text-[12px] leading-[1.45] text-muted [&_svg]:mt-px [&_svg]:flex-none [&_svg]:text-structure"
                >
                  <Info size={13} aria-hidden="true" focusable="false" />
                  <span>{note}</span>
                </li>
              {/each}
            </ul>
          {/if}

          <button
            class="inline-flex cursor-pointer items-center gap-[5px] border-0 bg-transparent p-0 text-[12px] font-semibold text-accent hover:text-text"
            type="button"
            onclick={openReference}
          >
            {i18n.t('algorithm.reference')}
            <ArrowRight size={14} aria-hidden="true" focusable="false" />
          </button>
        </div>
      </Popover.Content>
    </Popover.Root>
  </div>
</Panel>
