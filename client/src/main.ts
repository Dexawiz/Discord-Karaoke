import './style.css';

const app = document.querySelector<HTMLDivElement>('#app');

if (app) {
    app.innerHTML = `
        <h1>Discord Karaoke</h1>
        <p>Welcome to Karaoke!</p>
    `;
}