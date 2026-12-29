import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { fn } from "storybook/test";
import { Link } from "./link.component";

const meta = {
  component: Link,
  args: {
    children: "Visit the website",
    href: "https://example.com/",
    onClick: fn((event) => event.preventDefault()),
  },
} satisfies Meta<typeof Link>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const OpensInNewTab: Story = {
  args: { target: "_blank", rel: "noreferrer" },
};
