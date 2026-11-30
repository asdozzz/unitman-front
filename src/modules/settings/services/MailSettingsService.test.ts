import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
}));

vi.mock("@/bootstrap/apiClient", () => ({
    default: {
        get: mocks.get,
        post: mocks.post,
    },
}));

import MailSettingsService from "@/modules/settings/services/MailSettingsService";

describe("MailSettingsService", () => {
    beforeEach(() => {
        mocks.get.mockReset().mockResolvedValue({ status: "success", data: {} });
        mocks.post.mockReset().mockResolvedValue({ status: "success", data: {} });
    });

    it("reads settings and status from the admin endpoints", () => {
        MailSettingsService.getSettings();
        MailSettingsService.getStatus();

        expect(mocks.get).toHaveBeenNthCalledWith(1, "/admin/mailSettings");
        expect(mocks.get).toHaveBeenNthCalledWith(2, "/admin/mailSettings/status");
    });

    it("posts the save payload unchanged", () => {
        const payload = {
            enabled: true,
            host: "smtp.example.test",
            port: 587,
            encryption: "tls" as const,
            username: "user",
            password: "secret",
            clearPassword: false,
            fromAddress: "noreply@example.test",
            fromName: "Unitman",
        };

        MailSettingsService.saveSettings(payload);

        expect(mocks.post).toHaveBeenCalledWith("/admin/mailSettings", payload);
    });

    it("sends a test email without a recipient by default", () => {
        MailSettingsService.sendTest();

        expect(mocks.post).toHaveBeenCalledWith("/admin/mailSettings/test", {});
    });

    it("passes a trimmed recipient when provided", () => {
        MailSettingsService.sendTest("  admin@example.test ");

        expect(mocks.post).toHaveBeenCalledWith("/admin/mailSettings/test", {
            recipient: "admin@example.test",
        });
    });
});
