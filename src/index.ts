export { Invoice, DEFAULT_BASE_URL, COMPANY_HEADER } from "./client";
export type {
  ClassifyRequest,
  ClientOptions,
  CompanyOption,
  ExportInfo,
  InvoiceOptions,
  IssueRequest,
  PageQuery,
} from "./client";
export { OAuth } from "./oauth";
export type { OAuthLock, OAuthOptions, OAuthTokens } from "./oauth";
export { Clients } from "./clients";
export type {
  ClientChanges,
  ClientFields,
  ClientListQuery,
  ClientSource,
} from "./clients";
export { Items } from "./items";
export type {
  CatalogItem,
  ItemChanges,
  ItemFields,
  ItemImage,
  ItemImageFile,
  ItemImageList,
  ItemImageSaved,
  ItemImageSource,
  ItemImageUpload,
  ItemImageUrl,
  ItemKind,
  ItemListQuery,
  ItemSaved,
  ItemSource,
} from "./items";
export { Webhooks, WEBHOOK_EVENTS } from "./webhooks";
export type { WebhookEndpoint, WebhookEvent } from "./webhooks";
export { Company } from "./company";
export type {
  CompanyAddress,
  CompanyUpdate,
  DocumentCounterUpdate,
  FiscalFields,
  NfseProfileQuery,
} from "./company";
export { Integrations } from "./integrations";
export type { OrderQuery } from "./integrations";
export { Me } from "./me";
export type { CreditTransactionQuery, NotificationQuery } from "./me";
export { FiscalReference, Kind, KINDS } from "./reference";
export type { SearchQuery } from "./reference";
export type {
  IbsCbsAmounts,
  IbsCbsAppliedRates,
  IbsCbsCalculatedItem,
  IbsCbsCalculation,
  IbsCbsCalculationItem,
  IbsCbsCalculationRequest,
  IbsCbsDocumentType,
  IbsCbsIndicators,
  IbsCbsRates,
} from "./ibs-cbs";
export { FREIGHT_MODES, IBS_CBS_REGIMES, PRESENCES } from "./terms";
export type {
  Carrier,
  FreightMode,
  IbsCbsRegime,
  Intermediary,
  Payment,
  PaymentCard,
  PaymentLink,
  Presence,
  SaleTerms,
  Transport,
  TransportVolume,
} from "./terms";
export type {
  ApproximateTaxes,
  Condominium,
  CondominiumCharge,
  CondominiumChargeDetail,
  CondominiumDiscount,
  Construction,
  DateString,
  Decimal,
  DeductionDocument,
  DeductionSupplier,
  DeductionType,
  Deductions,
  Event,
  FederalTaxes,
  ForeignTrade,
  IbsCbsDeferral,
  IbsCbsGovernment,
  IbsCbsNfseFields,
  IbsCbsRecipient,
  IbsCbsRecipientAddress,
  IbsCbsRegularTaxation,
  IssDetails,
  IssMunicipalBenefit,
  IssRetention,
  IssSuspension,
  IssTaxation,
  MovableGood,
  MunicipalNfse,
  NfseDetails,
  NfseIntermediary,
  NfseProvider,
  OtherDfe,
  OtherDocument,
  OtherFiscalDocument,
  PaperInvoice,
  PersonAddress,
  PisCofins,
  RealEstate,
  RealEstateBaseAdjustment,
  RealEstateLease,
  RealEstateUnit,
  References,
  ServiceAddress,
  Substitution,
} from "./nfse";
export { Taxpayer } from "./taxpayer";
export { Address } from "./address";
export type { AddressFields } from "./address";
export {
  Direction,
  DocumentType,
  Environment,
  Manifestation,
  Purpose,
} from "./types";
export type {
  NbsSuggestion,
  NbsSuggestions,
  ReferenceSource,
  AuthorizedCompanies,
  AuthorizedCompany,
  InvoiceValidation,
  ReceivedSync,
  Usage,
  ValidationFinding,
  ValidationWarning,
  IssueWarning,
} from "./types";
export {
  InvoiceError,
  APIError,
  ClientAlreadyExistsError,
  ClientInactiveError,
  ClientNotFoundError,
  CompanyNotInScopeError,
  CompanyRequiredError,
  ConnectionFailedError,
  InsufficientPermissionError,
  ItemAlreadyExistsError,
  ItemImageLimitReachedError,
  ItemImageNotFoundError,
  ItemImagesUnavailableError,
  ItemInactiveError,
  ItemKindMismatchError,
  ItemNotFoundError,
  ItemTaxRegimeMismatchError,
  ItemTaxRequiredError,
  PaymentRequiredError,
  RateLimitedError,
  ReceivedXmlNotAvailableError,
  ValidationError,
} from "./errors";
export type { ErrorInfo } from "./errors";
export * as br from "./br";
