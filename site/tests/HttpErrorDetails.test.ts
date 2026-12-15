import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AxiosError, AxiosHeaders } from 'axios';
import { getHttpErrorMessage, getSearchErrorDetails } from '../src/utils/HttpErrorDetails.ts';

test('prefers the underlying server message over a generic error label', () => {
    assert.equal(getHttpErrorMessage({
        error: 'Account Creation Error',
        message: 'Error encountered while processing the incoming HTTP request: AccountCreation("email exists")',
    }), 'Error encountered while processing the incoming HTTP request: AccountCreation("email exists")');
});

test('search error details retain the upstream response or network failure without request headers', () => {
    const config = { method: 'get', url: '/search', headers: new AxiosHeaders({ Authorization: 'Bearer secret' }) };
    const response = { data: { message: 'Search unavailable' }, status: 503, statusText: 'Unavailable', headers: {}, config };
    const serverError = getSearchErrorDetails(new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, undefined, response));
    assert.match(serverError, /GET \/search\nHTTP 503 Unavailable/);
    assert.match(serverError, /Search unavailable/);
    assert.doesNotMatch(serverError, /Bearer secret/);
    const networkError = getSearchErrorDetails(new AxiosError('Network Error', 'ERR_NETWORK', config));
    assert.match(networkError, /No response received: ERR_NETWORK: Network Error/);
    assert.equal(getSearchErrorDetails(new Error('Invalid response')), 'Error: Invalid response');
});

test('uses detail fields and ignores status-only response strings', () => {
    assert.equal(getHttpErrorMessage({ detail: 'The email already exists' }), 'The email already exists');
    assert.equal(getHttpErrorMessage({
        code: 400,
        message: '400 Bad Request',
        error: 'Account Creation Error',
        request_id: '19b34da2-3e78-4679-ba83-d42a12e53b29',
    }), 'Account Creation Error');
    assert.equal(getHttpErrorMessage({
        code: 400,
        message: '400 Bad Request',
        error: 'Account Creation Error',
        request_id: '465c1699-dac7-4b09-aa4d-4b755a6ef76d',
    }, ['detail', 'details', 'message']), undefined);
    assert.equal(getHttpErrorMessage('500 Internal Server Error'), undefined);
});
