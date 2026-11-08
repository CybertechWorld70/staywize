import { describe, expect, it } from "vitest";
import { linkedLiveListing, parseAirbnbLink } from "./airbnb";

describe("Airbnb guest links", () => {
  it("accepts room links and strips unrelated trip parameters", () => {
    expect(parseAirbnbLink("https://www.airbnb.com/rooms/1283961792628406935?check_in=2026-12-01")).toEqual({ roomId: "1283961792628406935", url: "https://www.airbnb.com/rooms/1283961792628406935" });
  });
  it("rejects arbitrary URLs, spoofed hosts, credentials and short links", () => {
    for (const url of ["http://airbnb.com/rooms/123", "https://airbnb.com.evil.test/rooms/123", "https://user@airbnb.com/rooms/123", "https://localhost/rooms/123", "https://airbnb.com/s/abc", "https://airbnb.com:444/rooms/123"]) expect(parseAirbnbLink(url)).toBeNull();
  });
  it("does not make unlinked external apartments bookable", () => {
    expect(linkedLiveListing("123", null)).toBeNull();
    expect(linkedLiveListing("123", { status: "live", airbnb_room_id: "456" })).toBeNull();
  });
  it("only resolves an exact link to a live participating listing", () => {
    expect(linkedLiveListing("123", { status: "draft", airbnb_room_id: "123" })).toBeNull();
    expect(linkedLiveListing("123", { status: "live", airbnb_room_id: "123" })).toEqual({ status: "live", airbnb_room_id: "123" });
  });
});