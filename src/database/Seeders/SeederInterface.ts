/**
 * A seeder populates the database with the minimum initial data the app needs.
 * It carries no logging and no business orchestration — `up` inserts, `down` removes,
 * and both must be safe to run more than once.
 */
export interface SeederInterface {
    runUp(): Promise<void>;

    runDown(): Promise<void>;
}
