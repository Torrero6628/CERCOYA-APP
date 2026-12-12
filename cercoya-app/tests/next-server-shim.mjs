export class NextResponse extends Response {
  static json(body, init = {}) {
    return Response.json(body, init);
  }

  static next(init = {}) {
    return new Response(null, { status: 200, ...init });
  }

  static redirect(url, status = 307) {
    return new Response(null, { status, headers: { location: String(url) } });
  }
}
