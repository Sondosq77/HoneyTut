describe('Screen Integration Test', () => {
  it('Login and navigate between pages', () => {
    cy.visit('http://127.0.0.1:3000/login');

    cy.get('#email').type('admin@honeytut.com');
    cy.get('#password').type('admin123');
    cy.get('button[type="submit"]').click();

    cy.wait(1000);
    cy.url().should('include', '/dashboard');
    cy.contains('Dashboard');

    cy.visit('http://127.0.0.1:3000/Inventory-RawMaterials.html');
    cy.url().should('include', 'Inventory-RawMaterials.html');
    cy.contains('Raw Materials');

    cy.visit('http://127.0.0.1:3000/Production-Orders.html');
    cy.url().should('include', 'Production-Orders.html');
    cy.contains('Production Orders');
  });
});
