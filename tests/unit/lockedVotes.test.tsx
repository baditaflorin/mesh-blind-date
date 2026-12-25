import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMockRoom, linkMockRooms } from "@baditaflorin/mesh-common/testing";
import { describe, expect, it } from "vitest";
import { Feature } from "../../src/Feature";
import { config } from "../../src/config";

function threePhones() {
  const rooms = ["ana", "tom", "eve"].map((peerId) => createMockRoom({ peerId }));
  const [a, b, c] = rooms as [(typeof rooms)[0], (typeof rooms)[0], (typeof rooms)[0]];
  linkMockRooms(a, b);
  linkMockRooms(a, c);
  linkMockRooms(b, c);
  const phones = rooms.map((room) => {
    const view = within(render(<Feature room={room} config={config} />).container);
    fireEvent.change(view.getByPlaceholderText("your name"), { target: { value: room.peerId } });
    return view;
  });
  const tap = (phone: number, who: string, button: RegExp) => {
    const card = phones[phone]!.getByText(who, { selector: "strong" }).closest("li")!;
    fireEvent.click(within(card).getByRole("button", { name: button }));
  };
  return { rooms, phones, tap };
}

describe("locked votes", () => {
  it("shows a match on the two phones it is about, and on no other", () => {
    const { phones, tap } = threePhones();
    tap(0, "tom", /like/);
    tap(1, "ana", /like/);
    tap(2, "ana", /like/);
    tap(0, "eve", /pass/);
    for (const button of screen.getAllByRole("button", { name: /reveal mutual/ }))
      fireEvent.click(button);
    expect(phones[0]!.getByText(/4 votes · 1 mutual match$/)).toBeInTheDocument();
    expect(phones[1]!.getByText(/you have 1 mutual match!/)).toBeInTheDocument();
    expect(phones[2]!.getByText(/0 mutual matches/)).toBeInTheDocument();
  });

  it("puts nothing readable about an answer into the shared data", () => {
    const { rooms, tap } = threePhones();
    tap(0, "tom", /like/);
    tap(0, "eve", /pass/);
    const seen = rooms[2]!.doc.getMap<string>("lockedVotes");
    const [like, pass] = [seen.get("ana>tom")!, seen.get("ana>eve")!];
    expect(like).toMatch(/^[0-9a-f]+$/);
    expect(like).toHaveLength(pass.length);
    expect(JSON.stringify(rooms[2]!.doc.toJSON())).not.toMatch(/like|true|false/);
  });
});
