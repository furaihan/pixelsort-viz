<script lang="ts" module>
  import { type VariantProps, tv } from 'tailwind-variants';

  export const alertVariants = tv({
    base: "flex items-start gap-[9px] rounded-[var(--radius-sm)] border border-danger/45 bg-danger/8 px-3 py-[10px] text-left text-[12px] leading-[1.45] text-[color-mix(in_srgb,var(--danger)_25%,var(--text))] has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:gap-[9px] *:[svg]:shrink-0 *:[svg]:text-danger *:[svg:not([class*='size-'])]:size-4 group/alert relative w-full",
    variants: {
      variant: {
        default:
          'border-danger/45 bg-danger/8 text-[color-mix(in_srgb,var(--danger)_25%,var(--text))]',
        destructive:
          'border-danger/45 bg-danger/8 *:data-[slot=alert-description]:text-[color-mix(in_srgb,var(--danger)_25%,var(--text))] *:[svg]:text-danger',
        warning:
          'border-warning/40 bg-warning/7 text-[color-mix(in_srgb,var(--warning)_25%,var(--text))] *:[svg]:text-warning',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  });

  export type AlertVariant = VariantProps<typeof alertVariants>['variant'];
</script>

<script lang="ts">
  import { cn, type WithElementRef } from '$lib/utils.ts.js';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    ref = $bindable(null),
    class: className,
    variant = 'default',
    children,
    ...restProps
  }: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
    variant?: AlertVariant;
  } = $props();
</script>

<div
  bind:this={ref}
  data-slot="alert"
  role="alert"
  class={cn(alertVariants({ variant }), className)}
  {...restProps}
>
  {@render children?.()}
</div>
