const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.site-nav');

menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!open));
  navigation.classList.toggle('open', !open);
});

navigation.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    menuButton.setAttribute('aria-expanded', 'false');
    navigation.classList.remove('open');
  });
});

document.querySelector('#year').textContent = new Date().getFullYear();

const form = document.querySelector('#contact-form');
const status = document.querySelector('#form-status');

form.querySelectorAll('input, textarea').forEach((field) => {
  const update = () => field.closest('label').classList.toggle('filled', Boolean(field.value));
  field.addEventListener('input', update);
  update();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  status.textContent = '';

  if (!form.checkValidity()) {
    status.textContent = 'Revisa los campos antes de enviar.';
    form.reportValidity();
    return;
  }

  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = 'Enviando…';

  try {
    const response = await fetch('https://api.neuron4.com:8000/contact.php', {
      method: 'POST',
      body: new FormData(form)
    });
    const result = await response.text();
    if (!response.ok || result.trim() !== 'SUCCESS') throw new Error('Send failed');
    form.reset();
    form.querySelectorAll('label').forEach((label) => label.classList.remove('filled'));
    status.textContent = 'Mensaje enviado. Hablamos pronto.';
  } catch (error) {
    status.textContent = 'No hemos podido enviarlo. Inténtalo de nuevo más tarde.';
  } finally {
    button.disabled = false;
  }
});
