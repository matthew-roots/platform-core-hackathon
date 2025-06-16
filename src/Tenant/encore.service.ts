import { Service } from "encore.dev/service";
import { APIError, middleware } from "encore.dev/api";
import { APICallMeta } from "encore.dev";

export default new Service("Tenant", {
  // middlewares: [
  //   middleware(
  //     { target: { tags: ["paginated"] } },
  //     async (req, next) => {
  //       const page = parseInt(req.query.page as string, 10);
  //       if (page < 0) {
  //         throw APIError.invalidArgument(
  //           "Page must be greater than or equal to 0",
  //         );
  //       }
  //       if (page > 100) {
  //         throw APIError.invalidArgument(
  //           "Page must be less than or equal to 100",
  //         );
  //       }
  //         return next();
  //     },
  //   ),
  // ],
});
