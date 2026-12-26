import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Button } from "./button";

describe("<Button /> design system", () => {
  it("renders children and fires clicks", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Commander</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Commander" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it("respects disabled + variant classes", () => {
    render(<Button disabled variant="destructive">Supprimer</Button>);
    const btn = screen.getByRole("button", { name: "Supprimer" });
    expect(btn).toBeDisabled();
    expect(btn.className).toContain("bg-destructive");
  });
  it("asChild renders an anchor (Slot)", () => {
    render(
      <Button asChild>
        <a href="/shop">Boutique</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Boutique" })).toHaveAttribute("href", "/shop");
  });
});
