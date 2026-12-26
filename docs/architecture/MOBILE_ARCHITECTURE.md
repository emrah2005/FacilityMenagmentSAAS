# Mobile architecture

**Date:** 26 December 2026. **Status:** decided, not built. There is no mobile code in the repository.

## Decision

**One Flutter app, for workers first.** Residents and managers keep the web app on their phones.

| Option                            | Assessment                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| One role-based Flutter app        | **Chosen.** One code base, one release per store. Contractor and resident screens can be added by role |
| Separate worker and resident apps | Two store listings and release cycles without a present need                                           |
| Web app only                      | Works today, but offline work and reliable push notifications are harder                               |

Residents need no app: a QR code opens the report form at once, and an installation would stop most of them.

## Structure

`apps/mobile` holds the app, with the same modules as the web: tasks, assets, account.

| Need      | Approach                                                                                                          |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| Data      | The same Supabase project, as the signed-in worker. The same access rules and database functions apply            |
| Sign-in   | Supabase Auth. Tokens in Android Keystore and iOS Keychain through a secure storage package                       |
| Photos    | Camera, reduced on the phone, private storage. Needs the web upload step first                                    |
| Push      | Firebase Cloud Messaging, which also reaches iOS. A small server function sends it; its key never reaches the app |
| QR codes  | Camera scan that opens an asset. Needs assets first                                                               |
| Languages | Macedonian and English files with the same keys as the web                                                        |

## Offline work

1. The phone keeps a copy of the worker's own tasks.
2. Each offline action goes into a queue with its own key, so sending it twice stores it once.
3. Each action carries the status the worker saw. When the server has moved on, it refuses the action.
4. The app then shows both versions and the worker decides. It never overwrites newer server data by itself.
5. Notes, photos and time are added as new entries, so they cannot collide.

The database already refuses steps that do not follow from the current status. Still missing on the server: a key per action, and the seen status as a parameter.

## Before building

| Needed                                                    | State                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| Work orders on the hosted project                         | Done on 26 December 2026                                                 |
| Photos and storage                                        | Not built                                                                |
| Flutter and the Android tools on the development computer | Not installed. Drive C had about 8 GB free, which is too little for both |
| A Mac, or a cloud build service, for iOS                  | Missing                                                                  |
| Firebase project, Apple and Google developer accounts     | Missing                                                                  |
