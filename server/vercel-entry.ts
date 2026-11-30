import app from "../server";

export default {
  fetch(request: Request) {
    return app.fetch(request);
  },
};
