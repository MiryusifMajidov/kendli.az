import { CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor } from '@nestjs/common';
import { catchError, throwError, type Observable } from 'rxjs';
import { uploadErrorCode } from './media.helpers.js';

/**
 * Must be listed before the multer interceptor in @UseInterceptors so it wraps it: multer's
 * limit errors otherwise reach clients as English messages without the `{ code }` the apps localize.
 */
@Injectable()
export class UploadErrorsInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((err: unknown) => {
        const mapped = err instanceof HttpException ? uploadErrorCode(err.cause) : null;
        return throwError(() => (mapped ? new HttpException({ code: mapped.code }, mapped.status) : err));
      }),
    );
  }
}
