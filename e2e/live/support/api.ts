import { createHmac } from "node:crypto";
import type { APIRequestContext, APIResponse } from "@playwright/test";
import { ADMIN_LOGIN, ADMIN_PASSWORD, apiPath } from "./config";

type Envelope<T> =
  | { status: "success"; data: T }
  | { status: "fail"; data?: { message?: string } }
  | { status: "error"; message?: string; code?: string };

type LoginResponse = {
  token: string;
  user: {
    id: string;
    email: string;
    roles: string[];
    locale: string;
  };
};

export type RegisteredRunner = {
  runnerId: string;
  taskQueue: string;
  secret: string;
};

/**
 * Тонкий клиент реального API для подготовки данных.
 *
 * Провижининг идёт только через публичные эндпоинты и use case-и, без
 * прямых SQL-вставок в event store. Это держит тесты на контракте API.
 */
export class LiveApi {
  private constructor(
    private readonly request: APIRequestContext,
    private readonly token: string,
  ) {
  }

  static async asAdmin(request: APIRequestContext): Promise<LiveApi> {
    return LoginAs(request, ADMIN_LOGIN, ADMIN_PASSWORD);
  }

  static async login(
    request: APIRequestContext,
    email: string,
    password: string,
  ): Promise<LiveApi> {
    const response = await request.post(apiPath("/login"), {
      data: { username: email, password },
    });

    // Lexik отдаёт плоский `{token, user}` без конверта `{status,data}`.
    const data = response.ok()
      ? ((await response.json()) as LoginResponse)
      : null;

    if (data === null || typeof data.token !== "string") {
      throw new Error(
        `Логин ${email}: HTTP ${response.status()} ${await response.text()}`,
      );
    }

    return new LiveApi(request, data.token);
  }

  getToken(): string {
    return this.token;
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.token}` };
  }

  async requestRegistration(email: string, password: string): Promise<string> {
    const response = await this.request.post(apiPath("/account/requestRegistration"), {
      data: { email, password, locale: "ru" },
    });

    return (await unwrap<{ id: string }>(response)).id;
  }

  async verifyEmail(email: string, code: string): Promise<void> {
    const response = await this.request.post(apiPath("/account/verifyEmail"), {
      data: { email, code },
    });

    await unwrap<null>(response);
  }

  async createActiveAccount(
    email: string,
    password: string,
    roles = "ROLE_USER",
  ): Promise<string> {
    const register = await this.request.post(apiPath("/account/register"), {
      headers: this.headers(),
      data: { email, roles, locale: "ru", nickname: "" },
    });
    const { id } = await unwrap<{ id: string }>(register);

    await this.changePassword(id, password);

    return id;
  }

  async changePassword(accountId: string, newPassword: string): Promise<void> {
    const response = await this.request.post(
      apiPath("/account/changePasswordByAdmin"),
      {
        headers: this.headers(),
        data: { accountId, newPassword },
      },
    );

    await unwrap<null>(response);
  }

  async activateAccount(accountId: string): Promise<void> {
    const response = await this.request.post(apiPath("/account/activateByAdmin"), {
      headers: this.headers(),
      data: { accountId },
    });

    await unwrap<null>(response);
  }

  async blockAccount(accountId: string): Promise<void> {
    const response = await this.request.post(apiPath("/account/blockByAdmin"), {
      headers: this.headers(),
      data: { accountId },
    });

    await unwrap<null>(response);
  }

  async findRepoByName(name: string): Promise<{ id: string; name: string }> {
    const response = await this.request.post(apiPath("/repo/list"), {
      headers: this.headers(),
      data: { limit: 100, offset: 0 },
    });
    const repos = await unwrap<Array<{ id: string; name: string }>>(response);
    const repo = repos.find((item) => item.name === name);

    if (repo === undefined) {
      throw new Error(`Репозиторий ${name} не найден в /repo/list`);
    }

    return repo;
  }

  async findAccountByEmail(
    email: string,
  ): Promise<{ id: string; email: string } | null> {
    const response = await this.request.post(
      apiPath("/account/poluchitVsehPolzovateleiDlyAdministrorovaniya"),
      {
        headers: this.headers(),
        data: { query: email },
      },
    );
    const accounts = await unwrap<Array<{ id: string; email: string }>>(response);

    return accounts.find((item) => item.email === email) ?? null;
  }

  async addRepo(name: string): Promise<string> {
    const response = await this.request.post(apiPath("/repo/add"), {
      headers: this.headers(),
      data: {
        repoType: "GITLAB",
        repoName: name,
        token: `e2e-token-${name}`,
        repoUrl: `https://gitlab.example.com/e2e/${name}.git`,
      },
    });

    await unwrap<null>(response);

    return name;
  }

  async addProject(repoId: string, code: string, name: string): Promise<string> {
    const response = await this.request.post(apiPath("/project/add"), {
      headers: this.headers(),
      data: {
        repoId,
        projectCode: code,
        projectName: name,
        mainBranch: "main",
        memoryLimit: 1024,
        zashishennieVetki: [],
      },
    });

    await unwrap<null>(response);

    return code;
  }

  async findProjectByCode(
    code: string,
  ): Promise<{ id: string; code: string; name: string } | null> {
    const projects = await this.listProjects();

    return projects.find((project) => project.code === code) ?? null;
  }

  async listProjects(): Promise<Array<{ id: string; code: string; name: string }>> {
    const response = await this.request.post(apiPath("/project/list"), {
      headers: this.headers(),
      data: { limit: 100, offset: 0 },
    });

    return unwrap(response);
  }

  async getSettings(): Promise<{ nickname: string | null }> {
    const response = await this.request.get(
      apiPath("/account/poluchitNastroikiPolzovatelya"),
      { headers: this.headers() },
    );

    return unwrap(response);
  }

  async changeMyNickname(newNickname: string): Promise<void> {
    const response = await this.request.post(apiPath("/account/changeMyNickname"), {
      headers: this.headers(),
      data: { newNickname },
    });

    await unwrap<null>(response);
  }

  async registerRunner(hostname: string): Promise<RegisteredRunner> {
    const response = await this.request.post(apiPath("/runner/register"), {
      data: { hostname, version: "e2e" },
    });

    if (!response.ok()) {
      throw new Error(
        `Регистрация раннера: HTTP ${response.status()} ${await response.text()}`,
      );
    }

    // Контракт v2 отдаёт плоский JSON без конверта.
    return (await response.json()) as RegisteredRunner;
  }

  async setPublicAddress(runnerId: string, publicAddress: string): Promise<void> {
    const response = await this.request.put(
      apiPath(`/runner/${runnerId}/public-address`),
      {
        headers: this.headers(),
        data: { publicAddress },
      },
    );

    if (!response.ok()) {
      throw new Error(
        `Публичный адрес раннера: HTTP ${response.status()} ${await response.text()}`,
      );
    }
  }

  /** Подписанный health: без него раннер не выбирается для юнитов. */
  async sendHealth(runner: RegisteredRunner): Promise<void> {
    const body = JSON.stringify({
      runnerId: runner.runnerId,
      taskQueue: runner.taskQueue,
      active: true,
      unixtime: Math.floor(Date.now() / 1000),
    });
    const signature = createHmac("sha256", runner.secret)
      .update(body, "utf8")
      .digest("hex");
    const response = await this.request.post(apiPath("/runner/health"), {
      headers: {
        "Content-Type": "application/json",
        "X-Runner-Id": runner.runnerId,
        "X-Runner-Signature": signature,
      },
      data: body,
    });

    if (!response.ok()) {
      throw new Error(
        `Health раннера: HTTP ${response.status()} ${await response.text()}`,
      );
    }
  }

  async createUnit(
    projectId: string,
    unitName: string,
    branch = "feature/e2e",
  ): Promise<string> {
    const response = await this.request.post(apiPath("/unit/sozdat"), {
      headers: this.headers(),
      data: {
        projectId,
        unitName,
        branch,
        znacheniePeremenoi: [],
        memoryLimit: 1024,
        volumes: [],
      },
    });

    const data = await unwrap<{ id: string; vetkaZashishena?: boolean }>(response);

    return data.id;
  }
}

/** Логин без привязки к классу — нужен и в globalSetup-подобных сценариях. */
export async function LoginAs(
  request: APIRequestContext,
  email: string,
  password: string,
): Promise<LiveApi> {
  return LiveApi.login(request, email, password);
}

/** Разворачивает конверт и бросает понятную ошибку на любом неуспехе. */
export async function unwrap<T>(response: APIResponse): Promise<T> {
  const text = await response.text();
  let body: Envelope<T> | null = null;

  try {
    body = text === "" ? null : (JSON.parse(text) as Envelope<T>);
  } catch {
    body = null;
  }

  if (!response.ok() || body === null || body.status !== "success") {
    throw new Error(
      `${response.url()} -> HTTP ${response.status()}: ${errorDetails(body, text)}`,
    );
  }

  return body.data;
}

function errorDetails(
  body: Envelope<unknown> | null,
  fallback: string,
): string {
  if (body === null) {
    return fallback;
  }

  if ("message" in body && typeof body.message === "string") {
    return body.message;
  }

  const data = "data" in body ? body.data : undefined;

  if (
    data !== null &&
    typeof data === "object" &&
    "message" in data &&
    typeof (data as { message?: unknown }).message === "string"
  ) {
    return (data as { message: string }).message;
  }

  return fallback;
}
