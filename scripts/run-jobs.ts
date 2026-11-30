import { runAllJobs } from "../src/lib/jobs";

runAllJobs()
  .then((results) => {
    console.log(results.join("\n"));
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
