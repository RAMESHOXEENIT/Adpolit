import { inflateRawSync } from "node:zlib";

import { refreshMicrosoftToken } from "@/lib/microsoft/oauth";

const CUSTOMER_NAMESPACE = "https://bingads.microsoft.com/Customer/v13";
const REPORTING_NAMESPACE = "https://bingads.microsoft.com/Reporting/v13";
const CAMPAIGN_MANAGEMENT_NAMESPACE = "https://bingads.microsoft.com/CampaignManagement/v13";
const CUSTOMER_ENDPOINT =
  "https://clientcenter.api.bingads.microsoft.com/Api/CustomerManagement/v13/CustomerManagementService.svc";
const REPORTING_ENDPOINT =
  "https://reporting.api.bingads.microsoft.com/Api/Advertiser/Reporting/v13/ReportingService.svc";
const CAMPAIGN_MANAGEMENT_ENDPOINT =
  "https://campaign.api.bingads.microsoft.com/Api/Advertiser/CampaignManagement/v13/CampaignManagementService.svc";

export interface MicrosoftAdsCredentials {
  access_token: string;
  refresh_token: string;
  client_id: string;
  client_secret: string;
  developer_token: string;
  expires_at?: number;
  customer_id?: string;
}

export interface MicrosoftAdAccount {
  id: string;
  number: string;
  name: string;
  currency: string;
  status: string;
}

export interface MicrosoftCampaignDay {
  campaignId: string;
  name: string;
  status: "enabled" | "paused" | "removed" | "archived";
  date: string;
  currency: string;
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  conversionValue: number;
}

export interface MicrosoftAdGroup {
  id: string;
  campaignId: string;
  name: string;
  status: string;
}

export interface MicrosoftAd {
  id: string;
  adGroupId: string;
  name: string;
  status: string;
  type: string;
  headlines: string[];
  descriptions: string[];
  finalUrl: string | null;
}

export class MicrosoftAdvertisingClient {
  private credentials: MicrosoftAdsCredentials;

  constructor(credentials: MicrosoftAdsCredentials) {
    if (
      !credentials.access_token ||
      !credentials.refresh_token ||
      !credentials.client_id ||
      !credentials.client_secret ||
      !credentials.developer_token
    ) {
      throw new Error("Microsoft Ads credentials are incomplete");
    }
    this.credentials = { ...credentials };
  }

  getCredentials(): MicrosoftAdsCredentials {
    return { ...this.credentials };
  }

  async getUserCustomerId(): Promise<string> {
    const xml = await this.customerCall(
      "GetUser",
      `<GetUserRequest xmlns="${CUSTOMER_NAMESPACE}"><UserId xmlns:i="http://www.w3.org/2001/XMLSchema-instance" i:nil="true" /></GetUserRequest>`
    );
    const customerId = tagValue(xml, "CustomerId");
    if (!customerId || !/^\d+$/.test(customerId)) {
      throw new Error("Microsoft Ads did not return a customer ID for this login");
    }
    return customerId;
  }

  async listAccounts(): Promise<MicrosoftAdAccount[]> {
    const xml = await this.customerCall(
      "GetAccountsInfo",
      `<GetAccountsInfoRequest xmlns="${CUSTOMER_NAMESPACE}"><CustomerId xmlns:i="http://www.w3.org/2001/XMLSchema-instance" i:nil="true" /><OnlyParentAccounts>false</OnlyParentAccounts></GetAccountsInfoRequest>`
    );
    const blocks = [...xml.matchAll(/<(?:[\w.-]+:)?AccountInfo\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?AccountInfo\s*>/g)];
    const accounts: MicrosoftAdAccount[] = [];
    for (const [, block] of blocks) {
      const id = tagValue(block, "Id");
      const number = tagValue(block, "Number");
      if (!id || !number || !/^\d+$/.test(id)) continue;
      const account = await this.getAccount(id);
      accounts.push({
        id,
        number,
        name: tagValue(block, "Name") || `Microsoft Ads ${number}`,
        currency: account.currency,
        status: tagValue(block, "AccountLifeCycleStatus") || "Unknown",
      });
    }
    return accounts;
  }

  async getCampaignPerformance(
    accountId: string,
    startDate: string,
    endDate: string
  ): Promise<MicrosoftCampaignDay[]> {
    assertId(accountId, "account ID");
    assertDateRange(startDate, endDate);
    const customerId = this.credentials.customer_id ?? (await this.getUserCustomerId());
    const requestBody = `<SubmitGenerateReportRequest xmlns="${REPORTING_NAMESPACE}" xmlns:r="${REPORTING_NAMESPACE}">
      <ReportRequest xmlns:i="http://www.w3.org/2001/XMLSchema-instance" i:type="r:CampaignPerformanceReportRequest">
        <ExcludeColumnHeaders>false</ExcludeColumnHeaders><ExcludeReportFooter>true</ExcludeReportFooter>
        <ExcludeReportHeader>true</ExcludeReportHeader><Format>Csv</Format><FormatVersion>2.0</FormatVersion>
        <ReportName>AdPilot Campaign Performance</ReportName><ReturnOnlyCompleteData>false</ReturnOnlyCompleteData>
        <Aggregation>Daily</Aggregation>
        <Columns>
          <CampaignPerformanceReportColumn>CampaignId</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>CampaignName</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>CampaignStatus</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>TimePeriod</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>Impressions</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>Clicks</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>Spend</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>Conversions</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>Revenue</CampaignPerformanceReportColumn>
          <CampaignPerformanceReportColumn>CurrencyCode</CampaignPerformanceReportColumn>
        </Columns>
        <Scope><AccountIds><long>${accountId}</long></AccountIds></Scope>
        <Time><CustomDateRangeStart><Day>${dateParts(startDate).day}</Day><Month>${dateParts(startDate).month}</Month><Year>${dateParts(startDate).year}</Year></CustomDateRangeStart>
          <CustomDateRangeEnd><Day>${dateParts(endDate).day}</Day><Month>${dateParts(endDate).month}</Month><Year>${dateParts(endDate).year}</Year></CustomDateRangeEnd>
        </Time>
      </ReportRequest>
    </SubmitGenerateReportRequest>`;
    const submitted = await this.reportingCall(
      "SubmitGenerateReport",
      requestBody,
      accountId,
      customerId
    );
    const requestId = tagValue(submitted, "ReportRequestId");
    if (!requestId) throw new Error("Microsoft Ads did not return a report request ID");

    let downloadUrl: string | null = null;
    let reportReady = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const polled = await this.reportingCall(
        "PollGenerateReport",
        `<PollGenerateReportRequest xmlns="${REPORTING_NAMESPACE}"><ReportRequestId>${escapeXml(requestId)}</ReportRequestId></PollGenerateReportRequest>`,
        accountId,
        customerId
      );
      const status = tagValue(polled, "Status");
      if (status === "Success") {
        reportReady = true;
        downloadUrl = tagValue(polled, "ReportDownloadUrl");
        break;
      }
      if (status === "Error") {
        throw new Error(`Microsoft Ads report failed: ${tagValue(polled, "Message") || "provider returned an error"}`);
      }
      await delay(2000);
    }
    if (!reportReady) throw new Error("Microsoft Ads report did not finish within 60 seconds");
    if (!downloadUrl) return [];
    const reportUrl = new URL(downloadUrl);
    if (reportUrl.protocol !== "https:" || reportUrl.username || reportUrl.password) {
      throw new Error("Microsoft Ads returned an unexpected report download URL");
    }
    const reportResponse = await fetch(reportUrl, { cache: "no-store", redirect: "error" });
    if (!reportResponse.ok) {
      throw new Error(`Microsoft Ads report download failed ${reportResponse.status}`);
    }
    const csv = unzipCsv(Buffer.from(await reportResponse.arrayBuffer()));
    return parseCampaignCsv(csv);
  }

  async getAdGroups(accountId: string, campaignIds: string[]): Promise<MicrosoftAdGroup[]> {
    assertId(accountId, "account ID");
    const customerId = this.credentials.customer_id ?? (await this.getUserCustomerId());
    const groups: MicrosoftAdGroup[] = [];
    for (const campaignId of new Set(campaignIds)) {
      assertId(campaignId, "campaign ID");
      const xml = await this.campaignManagementCall(
        "GetAdGroupsByCampaignId",
        `<GetAdGroupsByCampaignIdRequest xmlns="${CAMPAIGN_MANAGEMENT_NAMESPACE}" xmlns:i="http://www.w3.org/2001/XMLSchema-instance"><CampaignId>${campaignId}</CampaignId><ReturnAdditionalFields i:nil="true" /></GetAdGroupsByCampaignIdRequest>`,
        accountId,
        customerId
      );
      for (const block of tagBlocks(xml, "AdGroup")) {
        const id = tagValue(block, "Id");
        if (!id || !/^\d+$/.test(id)) continue;
        groups.push({
          id,
          campaignId,
          name: tagValue(block, "Name") || `Microsoft ad group ${id}`,
          status: tagValue(block, "Status") || "Unknown",
        });
      }
    }
    return groups;
  }

  async getAds(accountId: string, adGroupIds: string[]): Promise<MicrosoftAd[]> {
    assertId(accountId, "account ID");
    const customerId = this.credentials.customer_id ?? (await this.getUserCustomerId());
    const adTypes = ["Text", "Image", "Product", "AppInstall", "ExpandedText", "DynamicSearch", "ResponsiveAd", "ResponsiveSearch", "Hotel"];
    const ads: MicrosoftAd[] = [];
    for (const adGroupId of new Set(adGroupIds)) {
      assertId(adGroupId, "ad group ID");
      const xml = await this.campaignManagementCall(
        "GetAdsByAdGroupId",
        `<GetAdsByAdGroupIdRequest xmlns="${CAMPAIGN_MANAGEMENT_NAMESPACE}" xmlns:i="http://www.w3.org/2001/XMLSchema-instance"><AdGroupId>${adGroupId}</AdGroupId><AdTypes>${adTypes.map((type) => `<AdType>${type}</AdType>`).join("")}</AdTypes><ReturnAdditionalFields i:nil="true" /></GetAdsByAdGroupIdRequest>`,
        accountId,
        customerId
      );
      for (const block of tagBlocks(xml, "Ad")) {
        const id = tagValue(block, "Id");
        if (!id || !/^\d+$/.test(id)) continue;
        const type = tagValue(block, "Type")
          ?? block.match(/\btype="[^"]*?:(\w+)"/i)?.[1]?.replace(/Ad$/, "")
          ?? "Unknown";
        const titles = [
          ...tagValues(block, "Title"),
          ...tagValues(block, "TitlePart1"),
          ...tagValues(block, "TitlePart2"),
          ...tagValues(block, "TitlePart3"),
          ...textsInContainer(block, "Headlines"),
        ];
        const descriptions = [
          ...tagValues(block, "Text"),
          ...tagValues(block, "TextPart2"),
          ...textsInContainer(block, "Descriptions"),
        ];
        ads.push({
          id,
          adGroupId,
          name: titles[0] || `${type} ${id}`,
          status: tagValue(block, "Status") || "Unknown",
          type,
          headlines: [...new Set(titles)],
          descriptions: [...new Set(descriptions)],
          finalUrl: textsInContainer(block, "FinalUrls")[0] ?? null,
        });
      }
    }
    return ads;
  }

  async getCredentialsWithCustomerId(): Promise<MicrosoftAdsCredentials> {
    if (!this.credentials.customer_id) {
      this.credentials.customer_id = await this.getUserCustomerId();
    }
    return this.getCredentials();
  }

  private async getAccount(accountId: string): Promise<{ currency: string }> {
    const xml = await this.customerCall(
      "GetAccount",
      `<GetAccountRequest xmlns="${CUSTOMER_NAMESPACE}"><AccountId>${accountId}</AccountId><ReturnAdditionalFields xmlns:i="http://www.w3.org/2001/XMLSchema-instance" i:nil="true" /></GetAccountRequest>`
    );
    return { currency: tagValue(xml, "CurrencyCode") || "USD" };
  }

  private async customerCall(action: string, body: string): Promise<string> {
    return this.soapCall(CUSTOMER_ENDPOINT, CUSTOMER_NAMESPACE, action, body);
  }

  private async reportingCall(
    action: string,
    body: string,
    accountId: string,
    customerId: string
  ): Promise<string> {
    return this.soapCall(REPORTING_ENDPOINT, REPORTING_NAMESPACE, action, body, {
      CustomerAccountId: accountId,
      CustomerId: customerId,
    });
  }

  private async campaignManagementCall(
    action: string,
    body: string,
    accountId: string,
    customerId: string
  ): Promise<string> {
    return this.soapCall(
      CAMPAIGN_MANAGEMENT_ENDPOINT,
      CAMPAIGN_MANAGEMENT_NAMESPACE,
      action,
      body,
      { CustomerAccountId: accountId, CustomerId: customerId }
    );
  }

  private async soapCall(
    endpoint: string,
    namespace: string,
    action: string,
    body: string,
    extraHeaders: Record<string, string> = {}
  ): Promise<string> {
    await this.ensureToken();
    const headers = [
      `<Action mustUnderstand="1">${action}</Action>`,
      `<AuthenticationToken>${escapeXml(this.credentials.access_token)}</AuthenticationToken>`,
      ...Object.entries(extraHeaders).map(([key, value]) => `<${key}>${escapeXml(value)}</${key}>`),
      `<DeveloperToken>${escapeXml(this.credentials.developer_token)}</DeveloperToken>`,
    ].join("");
    const envelope = `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:i="http://www.w3.org/2001/XMLSchema-instance"><s:Header xmlns="${namespace}">${headers}</s:Header><s:Body>${body}</s:Body></s:Envelope>`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: action,
      },
      body: envelope,
      cache: "no-store",
    });
    const xml = await response.text();
    const fault = tagValue(xml, "faultstring") ?? tagValue(xml, "Message");
    if (!response.ok || fault) {
      throw new Error(`Microsoft Ads ${action} failed ${response.status}${fault ? `: ${fault}` : ""}`);
    }
    return xml;
  }

  private async ensureToken(): Promise<void> {
    if (this.credentials.expires_at && Date.now() < this.credentials.expires_at - 60_000) return;
    const tokens = await refreshMicrosoftToken(this.credentials.refresh_token, {
      clientId: this.credentials.client_id,
      clientSecret: this.credentials.client_secret,
    });
    this.credentials = {
      ...this.credentials,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token ?? this.credentials.refresh_token,
      expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
    };
  }
}

function parseCampaignCsv(csv: string): MicrosoftCampaignDay[] {
  if (!csv.trim()) return [];
  const [headers, ...rows] = parseCsv(csv.trim());
  if (!headers) return [];
  const index = new Map(headers.map((header, i) => [header.replace(/[^a-z]/gi, "").toLowerCase(), i]));
  const requiredColumns = ["campaignid", "timeperiod", "impressions", "clicks", "spend"];
  if (requiredColumns.some((name) => !index.has(name))) {
    throw new Error("Microsoft Ads campaign report is missing required columns");
  }
  const column = (row: string[], name: string) => {
    const i = index.get(name.toLowerCase());
    return i === undefined ? "" : row[i] ?? "";
  };
  const output: MicrosoftCampaignDay[] = [];
  for (const row of rows) {
    const campaignId = column(row, "campaignid");
    const date = normalizeReportDate(column(row, "timeperiod"));
    if (!campaignId || !isDate(date)) continue;
    const conversions = parseNumber(column(row, "conversions"));
    output.push({
      campaignId,
      name: column(row, "campaignname") || `Microsoft campaign ${campaignId}`,
      status: campaignStatus(column(row, "campaignstatus")),
      date,
      currency: column(row, "currencycode") || "USD",
      impressions: parseNumber(column(row, "impressions")),
      clicks: parseNumber(column(row, "clicks")),
      spend: parseNumber(column(row, "spend")),
      conversions,
      conversionValue: parseNumber(column(row, "revenue")),
    });
  }
  return output;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') {
      field += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && char === ",") {
      row.push(field);
      field = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("Microsoft Ads returned an invalid CSV report");
  row.push(field);
  if (row.some((cell) => cell !== "")) rows.push(row);
  return rows;
}

function unzipCsv(data: Buffer): string {
  const maxReportBytes = 50 * 1024 * 1024;
  if (data.byteLength > maxReportBytes) throw new Error("Microsoft Ads report exceeds the 50 MB limit");
  for (let offset = 0; offset + 46 <= data.length; ) {
    if (data.readUInt32LE(offset) !== 0x02014b50) {
      offset += 1;
      continue;
    }
    const method = data.readUInt16LE(offset + 10);
    const compressedSize = data.readUInt32LE(offset + 20);
    const fileNameLength = data.readUInt16LE(offset + 28);
    const extraLength = data.readUInt16LE(offset + 30);
    const commentLength = data.readUInt16LE(offset + 32);
    const localOffset = data.readUInt32LE(offset + 42);
    const fileName = data.toString("utf8", offset + 46, offset + 46 + fileNameLength);
    if (fileName.toLowerCase().endsWith(".csv")) {
      if (data.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("Invalid Microsoft Ads ZIP report");
      const localNameLength = data.readUInt16LE(localOffset + 26);
      const localExtraLength = data.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = data.subarray(start, start + compressedSize);
      if (compressed.length !== compressedSize) throw new Error("Truncated Microsoft Ads report");
      if (method === 0) return compressed.toString("utf8");
      if (method === 8) return inflateRawSync(compressed).toString("utf8");
      throw new Error(`Unsupported Microsoft Ads report compression method: ${method}`);
    }
    offset += 46 + fileNameLength + extraLength + commentLength;
  }
  throw new Error("Microsoft Ads ZIP report did not contain a CSV file");
}

function tagValue(xml: string, tag: string): string | null {
  const safeTag = tag.trim();
  const match = new RegExp(`<(?:(?:[\\w.-]+):)?${safeTag}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${safeTag}\\s*>`, "i").exec(xml);
  return match?.[1] ? decodeXml(match[1].trim()) : null;
}

function tagValues(xml: string, tag: string): string[] {
  const safeTag = tag.trim();
  const matches = xml.matchAll(new RegExp(
    `<(?:(?:[\\w.-]+):)?${safeTag}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${safeTag}\\s*>`,
    "gi"
  ));
  return [...matches].map((match) => decodeXml(match[1].trim())).filter(Boolean);
}

function tagBlocks(xml: string, tag: string): string[] {
  const safeTag = tag.trim();
  const matches = xml.matchAll(new RegExp(
    `<(?:(?:[\\w.-]+):)?${safeTag}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${safeTag}\\s*>`,
    "gi"
  ));
  return [...matches].map((match) => match[1]);
}

function textsInContainer(xml: string, containerTag: string): string[] {
  const container = tagValue(xml, containerTag);
  return container ? tagValues(container, "Text").concat(tagValues(container, "string")) : [];
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function parseNumber(value: string): number {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "-") return 0;
  const parsed = Number(trimmed.replace(/,/g, "").replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(parsed)) throw new Error("Microsoft Ads returned a non-numeric report value");
  return parsed;
}

function campaignStatus(value: string): MicrosoftCampaignDay["status"] {
  switch (value.toLowerCase()) {
    case "active":
    case "enabled":
      return "enabled";
    case "paused":
      return "paused";
    case "deleted":
    case "removed":
      return "removed";
    case "archived":
      return "archived";
    default:
      return "paused";
  }
}

function assertId(value: string, description: string): void {
  if (!/^\d+$/.test(value)) throw new Error(`Invalid Microsoft Ads ${description}`);
}

function assertDateRange(start: string, end: string): void {
  if (!isDate(start) || !isDate(end) || start > end) {
    throw new Error("Invalid Microsoft Ads report date range");
  }
}

function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function normalizeReportDate(value: string): string {
  if (isDate(value)) return value;
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!match) return value;
  return `${match[3]}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`;
}

function dateParts(value: string): { day: number; month: number; year: number } {
  const [year, month, day] = value.split("-").map(Number);
  return { day, month, year };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
