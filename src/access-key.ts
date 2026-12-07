/**
 * An NF-e access key: 44 characters, digits except the issuer CNPJ's
 * first 12 positions, which may be uppercase letters once the CNPJ is
 * alphanumeric (from July 2026). Same pattern the API checks.
 */
export const NFE_ACCESS_KEY = /^[0-9]{6}[0-9A-Z]{12}[0-9]{26}$/;
