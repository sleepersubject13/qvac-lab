import {
    getSystemResources,
    close
} from "@qvac/sdk";

try {
    console.dir(await getSystemResources(), {depth: null});
} finally {
    await close();
}