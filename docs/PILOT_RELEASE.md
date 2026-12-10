# FieldSync stakeholder pilot

The first release is an invite-only mobile pilot for students, faculty
supervisors, and agency supervisors. Give testers individual accounts and
use fictional students, attendance, and PDFs for the walkthrough. The API,
database, and uploads belong to a separate pilot environment.

## Host the pilot

AWS is the proposed target. The local AWS CLI uses `us-east-1` and can
authenticate. The current identity could not list ACM certificates. Confirm
the FieldSync-owned account, region, API hostname, and deployment role before
creating resources. Confirm the expected monthly cost and where pilot data may
be hosted with the project owner.

| Component | Pilot deployment |
| --- | --- |
| API | ECS Fargate service using the image from `backend/Dockerfile`, behind an Application Load Balancer with an ACM certificate and HTTPS |
| Database | Private, encrypted RDS PostgreSQL with TLS certificate verification and automated backups |
| PDFs | Encrypted EFS mounted at `/data/uploads` through an access point for UID/GID 10001. Permit only the API task role and network path. |
| Secrets and monitoring | Secrets Manager for the database connection and JWT secret. CloudWatch for application logs and alarms on health, request errors, and backup failures. |
| Optional web access | Serve the Expo web export over HTTPS and allow its exact origin through the API. |

Use the [ECS EFS mount settings](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/specify-efs-config.html)
and [ECS secret injection](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/specifying-sensitive-data.html).
Keep the API tasks, RDS, and the upload file system accessible only over their
required network paths. Apply request limits to the login and refresh routes
at the public gateway before opening the pilot.

1. Build the API image from the exact release source. Push it to the
   pilot registry and record its digest. The build generates SQLC and
   includes `api`, `migrate`, and `provision`.
2. Provide `APP_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, and
   `CORS_ALLOWED_ORIGINS`. For a mobile-only pilot, use the API's exact
   HTTPS origin in the CORS allowlist. Add the exact web origin if publishing
   the Expo web client. Keep database and JWT credentials in the secret store.
3. Run `/usr/local/bin/migrate` as a one-off task against a fresh pilot
   database. After successful migration, deploy the API and confirm
   `GET /health` reports database connectivity through the HTTPS hostname.
4. Use `/usr/local/bin/provision` from a trusted operator job to bootstrap the
   administrator and create individual accounts. The command reads the
   password from standard input. Provide a random generated password via a
   secret source, avoiding command arguments and logs. Create the university,
   agency, and fieldwork reference data through the administrator APIs, then
   provision the accounts against those IDs. Verify the tester's role and
   affiliation using the pilot roster and deliver credentials separately.
5. Verify blocked public registration, role boundaries, PDF upload/download
   after replacing the API task, physical-device connectivity, and recovery
   after restarting the app. Restore a database backup and the matching
   upload backup to an isolated environment, and verify sample PDFs against
   their records. Keep the prior image digest for rollback. If a schema
   change is incompatible with the prior image, use the rehearsed restore
   or roll-forward procedure.

## Build and distribute the app

The repository contains an existing Expo project under `loges_s`. The
candidate iOS bundle ID and Android package ID are both
`com.logess.fieldsync`. Verify that identity against the store records
before the first upload. The Expo slug remains linked to the existing project.

In the EAS `preview` environment set `EXPO_PUBLIC_API_URL` to the pilot API
HTTPS origin. Use the `pilot` profile for signed store builds. It uses an EAS
Xcode 26 image and Expo SDK 54, which targets Android API 36. Use a separate
API and EAS environment for the `production` profile. The API URL is a
public build setting. Keep backend credentials out of both apps.
[Expo build settings](https://docs.expo.dev/eas/json/) ·
[Expo build images](https://docs.expo.dev/build-reference/infrastructure/) ·
[Apple SDK requirements](https://developer.apple.com/news/upcoming-requirements/?id=04282026a) ·
[Google Play target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878)

| Audience | Build and access |
| --- | --- |
| iPhone stakeholders | Build with `eas build --platform ios --profile pilot` and upload via `eas submit --platform ios --profile pilot`. Start with an App Store Connect internal group for team QA. Create an external TestFlight group, supply review information and synthetic review credentials, submit the first build for beta review, then issue approved testers email invitations. A limited invitation link can be used if appropriate. |
| Android stakeholders | Build the AAB with `eas build --platform android --profile pilot`. Upload to Google Play Internal testing, add the stakeholders' Google account emails, and share the opt-in link. A manual upload in Play Console works for the first pilot. Expo Submit can automate subsequent uploads once its Play credentials are configured. |
| Public launch | After pilot acceptance, complete the store listings, privacy and data handling disclosures, support and account lifecycle processes, production environment checks, and applicable store release reviews. Some new personal Play developer accounts have a separate closed-testing requirement before production. |

[Apple external TestFlight testing](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers) ·
[Google Play testing tracks](https://support.google.com/googleplay/android-developer/answer/9845334) ·
[Expo Android submission](https://docs.expo.dev/submit/android/) ·
[Google Play production testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)

Test the signed build on at least one real iPhone and Android device before
distribution. Cover sign-in, all role workflows, native time and date inputs,
PDF permissions, and session recovery. Check device notifications once the
Apple and Android push credentials are configured.

## Stakeholder message

> Hi, we’d like you to try the FieldSync pilot on your phone.
>
> **iPhone:** Open your TestFlight invitation and follow the prompts to install FieldSync.
>
> **Android:** Open [Google Play opt-in link] while signed into the Google account registered for the pilot. Join the test and install FieldSync from Google Play.
>
> We’ll share your FieldSync sign-in separately. Please try the walkthrough for your role using the sample records, and use fictional information for any new entries or uploads.
>
> Send feedback to [pilot contact]. Include your phone model, the action you tried, and what happened.
