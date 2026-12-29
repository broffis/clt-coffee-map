import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { fn } from "storybook/test";
import { TextInput } from "./text-input.component";

const meta = {
  component: TextInput,
  args: {
    label: "Shop name",
    name: "name",
    required: true,
    onChange: fn(),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: "24rem" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TextInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithHelp: Story = {
  args: { helpText: "Use the name shown on the shop's website." },
};
export const Invalid: Story = {
  args: {
    helpText: "Use the name shown on the shop's website.",
    error: "Enter a shop name.",
  },
};
export const Disabled: Story = {
  args: { disabled: true, defaultValue: "Example Coffee" },
};
export const Controlled: Story = {
  render: function ControlledStory(args) {
    const [value, setValue] = useState("");
    return (
      <TextInput
        {...args}
        value={value}
        onChange={(event) => {
          args.onChange?.(event);
          setValue(event.target.value);
        }}
      />
    );
  },
};
