import fs from "fs";
import puppeteer from "puppeteer";

interface GitHubDependent {
	/** 12 */
	forkCount: number;
	/** https://avatars.githubusercontent.com/u/43479785?s=40&v=4 */
	imageUrl: string;
	/** boluo */
	repoName: string;
	/** https://github.com/mythal/boluo */
	repoUrl: string;
	/** 18 */
	starCount: number;
}

const browser = await puppeteer.launch();
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1024 });

const allResults: GitHubDependent[] = [];

const org = process.argv[2];
const repo = process.argv[3];

if (!org || !repo) {
	throw new Error("org and repo are required");
}

await visitPage(`https://github.com/${org}/${repo}/network/dependents`);

async function visitPage(url: string) {
	await page.goto(url);
	// Wait for the dependents list to load
	await page.waitForSelector('div[data-test-id="dg-repo-pkg-dependent"]', {
		timeout: 10000,
	});
	const pageResults = await getDependents();
	pageResults.forEach((dependent) => {
		allResults.push(dependent);
	});
	const nextPageUrl = await getNextPageUrl();
	console.log('"%s"', nextPageUrl);
	if (nextPageUrl) {
		await visitPage(nextPageUrl);
	} else {
		// sort by starCount in descending order
		allResults.sort((a, b) => b.starCount - a.starCount);
		fs.writeFileSync("dependents.json", JSON.stringify(allResults, null, 2));
		await browser.close();
	}
}

async function getNextPageUrl() {
	return await page.evaluate(
		() =>
			Array.from(document.querySelectorAll("a.btn.BtnGroup-item"))
				.find((link) =>
					link.getAttribute("href")?.includes("dependents_after="),
				)
				?.getAttribute("href") || null,
	);
}

// Extract all dependents from the page
async function getDependents() {
	return await page.evaluate(() => {
		const pageResults: GitHubDependent[] = [];

		// Select all dependent repository rows
		const dependentElements = document.querySelectorAll(
			'div[data-test-id="dg-repo-pkg-dependent"]',
		);

		dependentElements.forEach((element) => {
			try {
				// Get the repository link
				const repoLink = element.querySelector(
					'a[data-hovercard-type="repository"]',
				);
				if (!repoLink) return;

				const href = repoLink.getAttribute("href") || "";
				const repoName = repoLink.textContent?.trim() || "";

				// Get the avatar/image URL
				const imgElement = element.querySelector("img[alt][src]");
				const imageUrl = imgElement?.getAttribute("src") || "";

				// Get stars count
				const starsElement =
					element.querySelector("svg.octicon-star")?.parentElement;
				const starsText = starsElement?.innerText?.trim() || "0";
				const starCount = parseInt(starsText.replace(/,/g, ""), 10) || 0;

				// Get forks count
				const forksElement = element.querySelector(
					"svg.octicon-repo-forked",
				)?.parentElement;
				const forksText = forksElement?.innerText?.trim() || "0";
				const forkCount = parseInt(forksText.replace(/,/g, ""), 10) || 0;

				pageResults.push({
					repoName,
					repoUrl: `https://github.com${href}`,
					imageUrl,
					starCount,
					forkCount,
				});
			} catch (error) {
				console.error("Error parsing dependent:", error);
			}
		});

		return pageResults;
	});
}
