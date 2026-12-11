import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { isPrivateAddress, signPayload, validateWebhookUrl } from "@/lib/webhooks";

describe("signPayload", () => {
  it("is sha256=<hex hmac of the raw body>", () => {
    const body = '{"a":1}';
    const expected = createHmac("sha256", "secret").update(body).digest("hex");
    expect(signPayload("secret", body)).toBe(`sha256=${expected}`);
    expect(signPayload("other", body)).not.toBe(signPayload("secret", body));
    expect(signPayload("secret", body + " ")).not.toBe(signPayload("secret", body));
  });
});

describe("isPrivateAddress", () => {
  it.each([
    "0.0.0.0", "10.0.0.1", "127.0.0.1", "127.1.2.3", "100.64.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255",
    "192.168.0.1", "198.18.0.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:7f00:1",
    "::ffff:10.0.0.1", "::ffff:169.254.169.254", "64:ff9b::7f00:1", "2002:7f00:1::", "[::1]", "not-an-ip",
  ])("blocks %s", (ip) => expect(isPrivateAddress(ip)).toBe(true));

  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.63.0.1", "93.184.216.34", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "allows %s",
    (ip) => expect(isPrivateAddress(ip)).toBe(false),
  );
});

describe("validateWebhookUrl (non-production)", () => {
  it("allows https and http only to localhost", async () => {
    expect(await validateWebhookUrl("https://example.com/hook")).toBeNull();
    expect(await validateWebhookUrl("http://localhost:3999/hook")).toBeNull();
    expect(await validateWebhookUrl("http://example.com/hook")).not.toBeNull();
    expect(await validateWebhookUrl("javascript:alert(1)")).not.toBeNull();
    expect(await validateWebhookUrl("nonsense")).not.toBeNull();
    expect(await validateWebhookUrl("https://a:b@example.com/")).not.toBeNull();
    expect(await validateWebhookUrl("https://10.0.0.5/")).not.toBeNull();
  });
});
