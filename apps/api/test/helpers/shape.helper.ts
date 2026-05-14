export function assertSuccessShape(body: unknown): void {
  expect(body).toMatchObject({
    status: true,
    message: expect.any(String),
  });
  expect((body as Record<string, unknown>).data).toBeDefined();
}

export function assertErrorShape(body: unknown, expectErrors = false): void {
  expect(body).toMatchObject({
    status: false,
    message: expect.any(String),
  });
  if (expectErrors) {
    expect((body as Record<string, unknown>).errors).toBeDefined();
    expect(typeof (body as Record<string, unknown>).errors).toBe('object');
  } else {
    expect((body as Record<string, unknown>).errors).toBeUndefined();
  }
}
