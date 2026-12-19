import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/* One .mdx file per article in src/content/deep-dive. The file name becomes the URL. */
const deepDive = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/deep-dive' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    topic: z.string(),
    author: z.string(),
    date: z.coerce.date(),
    minutes: z.number(),
    image: z.string(),
    alt: z.string(),
    order: z.number().default(99),
    draft: z.boolean().default(false),
  }),
});
export const collections = { deepDive };
