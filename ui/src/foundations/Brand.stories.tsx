import type { Meta, StoryObj } from "@storybook/react-vite";

import { brandFiles } from "#ui/brands";
import { brandFileUsage } from "#ui/tokens/usage";

const meta = { title: "Foundations/Brand", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const urls = import.meta.glob("/src/assets/brands/okroot/*", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export const Files: Story = {
  render: () => (
    <ul className="grid list-none gap-4 p-0 sm:grid-cols-2">
      {brandFiles.map((file) => (
        <li key={file} className="flex items-center gap-4 rounded-surface border border-border bg-surface p-3">
          <img src={urls[`/src/assets/brands/okroot/${file}`]} alt="" className="h-16 w-16 object-contain" />
          <div className="font-body text-caption">
            <p className="m-0 text-label-md text-fg">brands/okroot/{file}</p>
            <p className="m-0 text-fg-muted">{brandFileUsage[file]}</p>
          </div>
        </li>
      ))}
    </ul>
  ),
};
